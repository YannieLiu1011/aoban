import { fail, json } from '@/lib/http';
import { getInsight, getWarns, warmList, type Insight } from '@/lib/insight';
import { FORCE_OFFLINE, withTimeout } from '@/lib/routeSeeds';

export const dynamic = 'force-dynamic';

/**
 * 知乎怎么说 / 避坑提醒：
 *  GET ?names=大三巴牌坊|官也街&mode=warn   → 一批地点的避坑提醒（知乎搜索，自动加载）
 *  GET ?name=大三巴牌坊                      → 单个地点的完整内容（知乎直答总结 + 避坑 + 出处，点开才查）
 *  GET ?warm=1                               → 路演前预热必去景点和推荐路线核心点（会用掉一些直答额度）
 *  加 &offline=1 只用澳伴整理的资料，不请求知乎
 */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const offline = q.get('offline') === '1' || FORCE_OFFLINE;

  if (q.get('warm') === '1') {
    const names = warmList();
    let ok = 0;
    for (const n of names) {
      const r = await getInsight(n, offline).catch(() => null);
      if (r && !r.demo) ok++;
    }
    return json({ total: names.length, fromZhihu: ok });
  }

  const one = q.get('name');
  if (one) {
    const insight = await withTimeout(getInsight(one, offline), 12_000, null);
    return insight ? json({ insight }) : fail('知乎暂时没有响应', 504);
  }

  const names = (q.get('names') ?? '').split('|').map((x) => x.trim()).filter(Boolean).slice(0, 14);
  if (!names.length) return fail('缺少地点');
  const items: Record<string, Insight> = {};
  // 4 个一组并发，整体最多等 10 秒，没查完的先不显示
  const run = async () => {
    for (let i = 0; i < names.length; i += 4) {
      const batch = await Promise.all(names.slice(i, i + 4).map((n) => getWarns(n, offline).catch(() => null)));
      batch.forEach((r, k) => {
        if (r) items[names[i + k]] = r;
      });
    }
  };
  await withTimeout(run(), 10_000, undefined);
  return json({ items });
}
