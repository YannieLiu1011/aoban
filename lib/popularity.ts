/**
 * 知乎热度：用知乎搜索查一组「第一次去澳门」「必去」「必吃」类关键词，
 * 统计每个景点 / 餐厅在多少篇内容里被提到，按赞同数加权。结果缓存 24 小时，所有用户共享。
 *
 * 每次刷新只调用 8 次知乎搜索（每天额度 5000 次）。
 */
import { findPlaces, PLACES } from './places';
import { ZHIHU_CONFIGURED, zhihuSearch, type ZhihuSearchHit } from './zhihu';

const SIGHT_QUERIES = ['澳门 必去 景点', '第一次去澳门 攻略', '澳门 一日游 路线', '澳门 旅游 打卡 推荐'];
const FOOD_QUERIES = ['澳门 必吃 美食 推荐', '澳门 本地人 推荐 餐厅', '澳门 茶餐厅 推荐', '澳门 葡挞 猪扒包 哪家好'];

export interface PopEntry {
  id: string;
  /** 被多少篇内容提到 */
  count: number;
  /** 0–1，按赞同数加权后归一化 */
  score: number;
  /** 提到它的高赞内容，最多 3 篇 */
  samples: { title: string; url: string; votes?: number }[];
}

export interface Popularity {
  byId: Record<string, PopEntry>;
  sights: PopEntry[];
  eats: PopEntry[];
  demo: boolean;
  updatedAt: string;
}

let cache: { at: number; data: Popularity } | null = null;

/** 未接知乎接口时的示例热度（按常见攻略里的知名度粗略排列，仅用于演示） */
const DEMO: Record<string, number> = {
  'ruins-st-paul': 1, 'senado-square': 0.92, 'grand-lisboa': 0.8, venetian: 0.78, 'parisian-eiffel': 0.75, 'macau-tower': 0.7,
  'cunha-street': 0.7, 'mount-fortress': 0.62, 'a-ma-temple': 0.6, 'wynn-palace': 0.55, 'taipa-houses': 0.5, 'coloane-village': 0.45,
  'felicidade-street': 0.45, 'travessa-amor': 0.4, 'guia-lighthouse': 0.35, 'fishermans-wharf': 0.3, 'giant-panda': 0.3,
  'margaret-egg-tart': 1, 'tai-lei-loi-kei': 0.9, 'lord-stows': 0.85, 'wong-chi-kei': 0.7, 'yee-shun': 0.6, 'mok-yi-kei': 0.55,
  'cheong-kei': 0.45, 'chan-kwong-kei': 0.4,
};

function tally(hits: ZhihuSearchHit[]): Record<string, PopEntry> {
  const seen = new Set<string>();
  const raw: Record<string, { count: number; weight: number; samples: PopEntry['samples'] }> = {};
  for (const h of hits) {
    if (seen.has(h.url)) continue;
    seen.add(h.url);
    // 一篇内容里提到几个地点，每个都算一次；赞同数越高权重越大
    const w = 1 + Math.log10(1 + (h.votes ?? 0)) / 2;
    for (const p of findPlaces(`${h.title} ${h.text ?? h.excerpt}`)) {
      const r = (raw[p.id] ??= { count: 0, weight: 0, samples: [] });
      r.count += 1;
      r.weight += w;
      r.samples.push({ title: h.title, url: h.url, votes: h.votes });
    }
  }
  const max = Math.max(1, ...Object.values(raw).map((r) => r.weight));
  return Object.fromEntries(
    Object.entries(raw).map(([id, r]) => [
      id,
      { id, count: r.count, score: r.weight / max, samples: r.samples.sort((a, b) => (b.votes ?? 0) - (a.votes ?? 0)).slice(0, 3) },
    ]),
  );
}

export async function getPopularity(): Promise<Popularity> {
  if (cache && Date.now() - cache.at < 24 * 3600_000) return cache.data;
  let byId: Record<string, PopEntry> = {};
  let demo = true;
  if (ZHIHU_CONFIGURED) {
    const results = await Promise.all([...SIGHT_QUERIES, ...FOOD_QUERIES].map((q) => zhihuSearch(q, 10).catch(() => [] as ZhihuSearchHit[])));
    byId = tally(results.flat());
    demo = Object.keys(byId).length === 0; // 接口失败时退回示例
  }
  if (demo) {
    byId = Object.fromEntries(
      Object.entries(DEMO).map(([id, score]) => [
        id,
        { id, count: Math.round(score * 12), score, samples: [{ title: `知乎搜索：澳门 ${PLACES.find((p) => p.id === id)?.name.zh ?? ''}（示例）`, url: `https://www.zhihu.com/search?type=content&q=${encodeURIComponent(`澳门 ${PLACES.find((p) => p.id === id)?.name.zh ?? ''}`)}` }] },
      ]),
    );
  }
  const isFood = (id: string) => PLACES.find((p) => p.id === id)?.kind === 'food';
  const ranked = Object.values(byId).sort((a, b) => b.score - a.score);
  const data: Popularity = {
    byId,
    sights: ranked.filter((e) => !isFood(e.id)).slice(0, 10),
    eats: ranked.filter((e) => isFood(e.id)).slice(0, 8),
    demo,
    updatedAt: new Date().toISOString(),
  };
  // 示例数据只缓存 10 分钟，方便填好密钥后尽快换成真实热度
  cache = { at: demo ? Date.now() - 24 * 3600_000 + 600_000 : Date.now(), data };
  return data;
}

export { tally };
