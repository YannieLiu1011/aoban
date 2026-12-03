import { authorizeUrl, cookieHeader, OAUTH_CONFIGURED, PENDING_COOKIE } from '@/lib/session';

export const dynamic = 'force-dynamic';

/**
 * 发起知乎登录。知乎回调不回传 state，所以登录前在浏览器写一个 10 分钟有效的随机标记，
 * 回调时必须带着这个标记才接受，防止别人把自己的授权码塞给你（登录 CSRF）。
 */
export async function GET(req: Request) {
  const home = new URL('/', req.url);
  if (!OAUTH_CONFIGURED) {
    home.searchParams.set('login', 'unconfigured');
    return Response.redirect(home, 302);
  }
  const nonce = crypto.randomUUID();
  return new Response(null, {
    status: 302,
    headers: { Location: authorizeUrl(), 'Set-Cookie': cookieHeader(PENDING_COOKIE, nonce, 600, req) },
  });
}
