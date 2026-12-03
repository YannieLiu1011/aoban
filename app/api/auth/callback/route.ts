import { cookieHeader, exchangeCode, fetchUser, PENDING_COOKIE, readCookie, sealSession, SESSION_COOKIE } from '@/lib/session';

export const dynamic = 'force-dynamic';

/** 知乎授权回调：实测参数名是 authorization_code，同时兼容 code */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get('authorization_code') ?? url.searchParams.get('code');
  const home = new URL('/', req.url);
  const back = (status: string, cookies: string[] = []) => {
    home.searchParams.set('login', status);
    const headers = new Headers({ Location: home.toString() });
    for (const c of [...cookies, cookieHeader(PENDING_COOKIE, '', 0, req)]) headers.append('Set-Cookie', c);
    return new Response(null, { status: 302, headers });
  };

  if (!code) return back('denied');
  if (!readCookie(req, PENDING_COOKIE)) return back('expired');

  try {
    const { token, expiresIn } = await exchangeCode(code);
    const user = await fetchUser(token);
    const exp = Date.now() + expiresIn * 1000;
    const sealed = await sealSession({ t: token, exp, u: user });
    return back('ok', [cookieHeader(SESSION_COOKIE, sealed, expiresIn, req)]);
  } catch (e) {
    console.error('[oauth]', e instanceof Error ? e.message : e);
    return back('failed');
  }
}
