/**
 * 知乎 OAuth 登录与会话。
 *
 * 协议依据：zhihu-cli Skill references/oauth.md、hackathon-oauth.md、hackathon-user-profile-api.md。
 * - 授权页：https://openapi.zhihu.com/authorize?redirect_uri=&app_id=&response_type=code
 * - 回调参数实测为 authorization_code（兼容 code），且不回传 state
 * - 换 token：POST https://openapi.zhihu.com/access_token（表单）
 * - 用户信息：GET https://openapi.zhihu.com/user（Bearer OAuth token）
 *
 * 会话：OAuth token 用 AES-GCM 加密后放进 HttpOnly Cookie。浏览器读不到明文，
 * 多实例 / Serverless 部署下也不会丢会话（AI Works 不提供共享存储）。
 */
import type { ZhihuUser } from './types';

export const OAUTH_CONFIGURED = Boolean(
  process.env.ZHIHU_OAUTH_APP_ID && process.env.ZHIHU_OAUTH_APP_KEY && process.env.ZHIHU_OAUTH_REDIRECT_URI,
);

export const SESSION_COOKIE = 'aoban_session';
export const PENDING_COOKIE = 'aoban_oauth_pending';

interface SessionData {
  t: string; // OAuth access token
  exp: number; // 过期时间（毫秒）
  u: ZhihuUser;
}

const enc = new TextEncoder();
const dec = new TextDecoder();

async function key(): Promise<CryptoKey> {
  const material = `${process.env.SESSION_SECRET || ''}|${process.env.ZHIHU_OAUTH_APP_KEY || 'dev-only'}`;
  const hash = await crypto.subtle.digest('SHA-256', enc.encode(material));
  return crypto.subtle.importKey('raw', hash, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

const b64url = (buf: Uint8Array) => Buffer.from(buf).toString('base64url');
const unb64url = (s: string) => new Uint8Array(Buffer.from(s, 'base64url'));

export async function sealSession(data: SessionData): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(), enc.encode(JSON.stringify(data))));
  return `${b64url(iv)}.${b64url(ct)}`;
}

export async function openSession(cookie: string | undefined): Promise<SessionData | null> {
  if (!cookie) return null;
  try {
    const [iv, ct] = cookie.split('.');
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64url(iv) }, await key(), unb64url(ct));
    const data = JSON.parse(dec.decode(pt)) as SessionData;
    return data.exp > Date.now() ? data : null;
  } catch {
    return null;
  }
}

export function readCookie(req: Request, name: string): string | undefined {
  const raw = req.headers.get('cookie') ?? '';
  for (const part of raw.split(/;\s*/)) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i) === name) return decodeURIComponent(part.slice(i + 1));
  }
  return undefined;
}

export function cookieHeader(name: string, value: string, maxAgeSec: number, req: Request): string {
  const secure = new URL(req.url).protocol === 'https:' ? '; Secure' : '';
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${secure}`;
}

export async function currentSession(req: Request): Promise<SessionData | null> {
  return openSession(readCookie(req, SESSION_COOKIE));
}

export function authorizeUrl(): string {
  const p = new URLSearchParams({
    redirect_uri: process.env.ZHIHU_OAUTH_REDIRECT_URI!,
    app_id: process.env.ZHIHU_OAUTH_APP_ID!,
    response_type: 'code',
  });
  return `https://openapi.zhihu.com/authorize?${p}`;
}

export async function exchangeCode(code: string): Promise<{ token: string; expiresIn: number }> {
  const res = await fetch('https://openapi.zhihu.com/access_token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      app_id: process.env.ZHIHU_OAUTH_APP_ID!,
      app_key: process.env.ZHIHU_OAUTH_APP_KEY!,
      grant_type: 'authorization_code',
      redirect_uri: process.env.ZHIHU_OAUTH_REDIRECT_URI!,
      code,
    }),
    cache: 'no-store',
  });
  const json = (await res.json()) as { access_token?: string; expires_in?: number };
  // 业务字段 code: 20000 表示成功，以 access_token 是否存在为准
  if (!json.access_token) throw new Error('知乎授权失败：没有拿到 access_token');
  return { token: json.access_token, expiresIn: json.expires_in ?? 3600 };
}

export async function fetchUser(token: string): Promise<ZhihuUser> {
  const res = await fetch('https://openapi.zhihu.com/user', {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  // uid 可能超过 JS 安全整数范围：解析前先把数字改成字符串，避免精度丢失
  const text = (await res.text()).replace(/"uid"\s*:\s*(\d+)/, '"uid":"$1"');
  const json = JSON.parse(text) as { uid?: string; hash_id?: string; fullname?: string; avatar_path?: string };
  const id = json.hash_id || json.uid;
  if (!id || !json.fullname) throw new Error('知乎授权失败：没有拿到用户信息');
  return { id, name: json.fullname, avatar: json.avatar_path };
}
