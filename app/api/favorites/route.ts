import { json } from '@/lib/http';
import { seedsFrom } from '@/lib/seeds';
import { currentSession } from '@/lib/session';
import { userFavorites, ZHIHU_CONFIGURED, ZhihuError } from '@/lib/zhihu';

export const dynamic = 'force-dynamic';

/**
 * 收藏夹一键变行程，三种身份，按顺序选择：
 * 1. 用户已用知乎 OAuth 登录 → 读他自己的收藏
 * 2. 设置了 DEMO_OWNER_FAVORITES=true → 读 Access Secret 所属的团队演示账号的收藏（界面明确标注「演示账号」）
 * 3. 其他情况 → 示例收藏
 */
export async function GET(req: Request) {
  const session = await currentSession(req);
  const owner = !session && ZHIHU_CONFIGURED && process.env.DEMO_OWNER_FAVORITES === 'true';
  try {
    const { items, scanned, demo } = await userFavorites(session?.t, { owner });
    const mode = session ? 'user' : owner ? 'owner' : 'demo';
    const label = mode === 'user' ? '你的收藏' : mode === 'owner' ? '演示账号的收藏' : '示例收藏';
    const seeds = seedsFrom(
      items.map((i) => ({ title: i.title, text: i.excerpt, url: i.url, demo: i.demo })),
      'favorite',
      label,
    );
    return json({ mode, loggedIn: Boolean(session), demo: Boolean(demo), scanned, count: items.length, ...seeds });
  } catch (e) {
    if (e instanceof ZhihuError && e.code === 20001) return json({ error: '知乎授权已失效，请重新登录', relogin: true }, 401);
    console.error('[favorites]', e);
    return json({ error: '暂时读取不到收藏，请稍后再试' }, 502);
  }
}
