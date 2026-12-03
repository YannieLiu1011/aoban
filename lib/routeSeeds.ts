/**
 * 「根据选择用知乎规划路线」：把调整偏好里的每个选项（出游对象、追星、美食、拍照、预算、游玩地点）
 * 分别变成一组知乎搜索关键词，搜出高赞内容，找出里面提到的澳门地点作为优先安排的地点，
 * 并把这些知乎内容挂到对应卡片的出处里。
 */
import { enrichPlan } from './enrich';
import { generatePlan, type PopMap } from './planner';
import { seedsFrom, type GuideText } from './seeds';
import type { Plan, Preferences, Source } from './types';
import { isLow, ZHIHU_CONFIGURED, zhihuSearch, type ZhihuSearchHit } from './zhihu';

/** 等不到就放弃：路演现场网络不稳时别让页面一直转圈 */
export function withTimeout<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([p, new Promise<T>((r) => setTimeout(() => r(fallback), ms))]);
}
const TIMEOUT = Symbol('timeout');
/** 规划用的每组知乎搜索最多等 5 秒 */
const SEARCH_MS = 5_000;
/** 补充知乎经验最多等 8 秒 */
const ENRICH_MS = 8_000;

/** 强制离线演示：环境变量 AOBAN_OFFLINE=1，或页面地址加 ?offline=1 */
export const FORCE_OFFLINE = process.env.AOBAN_OFFLINE === '1';

export interface RouteQuery {
  q: string;
  /** 卡片出处里显示的说明，如「知乎 · 情侣路线」 */
  label: string;
}

const ISLAND_Q: Record<string, RouteQuery> = {
  peninsula: { q: '澳门半岛 世遗 一日游 路线', label: '知乎 · 澳门半岛路线' },
  taipa: { q: '氹仔 路氹 一日游 路线', label: '知乎 · 氹仔路线' },
  coloane: { q: '路环 一日游 路线', label: '知乎 · 路环路线' },
};

/** 按偏好生成知乎搜索关键词（最多 6 组，控制额度） */
export function routeQueries(prefs: Preferences): RouteQuery[] {
  const t = new Set(prefs.tags);
  const out: RouteQuery[] = [];
  // 出游对象
  if (t.has('elder')) out.push({ q: '澳门 带老人 少走路 路线', label: '知乎 · 带老人路线' });
  if (t.has('kids')) out.push({ q: '澳门 亲子游 带小孩 景点', label: '知乎 · 带小孩路线' });
  if (t.has('family') && !t.has('elder') && !t.has('kids')) out.push({ q: '澳门 家庭游 攻略', label: '知乎 · 家庭出游' });
  if (t.has('couple')) out.push({ q: '澳门 情侣 约会 浪漫 路线', label: '知乎 · 情侣路线' });
  if (t.has('friends')) out.push({ q: '澳门 和朋友 一起玩 攻略', label: '知乎 · 朋友出游' });
  if (t.has('solo')) out.push({ q: '澳门 一个人 旅行 路线', label: '知乎 · 独自出行' });
  // 追星
  if (t.has('kpop')) out.push({ q: '澳门 韩团 同款 打卡', label: '知乎 · 韩娱同款' });
  if (t.has('cpop')) out.push({ q: '澳门 明星同款 打卡 取景地', label: '知乎 · 内娱同款' });
  if (t.has('idol') && !t.has('kpop') && !t.has('cpop')) out.push({ q: '澳门 追星 打卡 路线', label: '知乎 · 追星路线' });
  // 兴趣
  if (t.has('food')) {
    const q = prefs.budget === 'low' ? '澳门 平价 美食 本地人' : prefs.budget === 'high' ? '澳门 米其林 餐厅 推荐' : '澳门 美食 路线';
    out.push({ q, label: '知乎 · 美食路线' });
  }
  if (t.has('photo')) out.push({ q: '澳门 拍照 机位 出片 路线', label: '知乎 · 拍照路线' });
  // 预算
  if (prefs.budget === 'low') out.push({ q: '澳门 穷游 省钱 免费景点', label: '知乎 · 省钱攻略' });
  if (prefs.budget === 'high') out.push({ q: '澳门 高端 度假 酒店 体验', label: '知乎 · 品质游' });
  // 游玩地点
  for (const i of prefs.islands ?? []) if (ISLAND_Q[i]) out.push(ISLAND_Q[i]);
  if (!out.length) out.push({ q: '澳门 旅行攻略 路线', label: '知乎 · 澳门攻略' });
  return out.slice(0, 6);
}

export interface RouteSeeds {
  seedIds: string[];
  seedSources: Record<string, Source[]>;
  queries: RouteQuery[];
  /** 知乎接口能连上（至少一组搜索成功返回） */
  reachable: boolean;
}

/** 搜知乎 → 每组关键词取高赞内容 → 找出提到的地点 */
export async function zhihuRouteSeeds(prefs: Preferences): Promise<RouteSeeds> {
  const queries = routeQueries(prefs);
  if (!ZHIHU_CONFIGURED) return { seedIds: [], seedSources: {}, queries, reachable: false };
  if (await withTimeout(isLow('zhihu_search').catch(() => false), 2_000, false)) return { seedIds: [], seedSources: {}, queries, reachable: true };
  let ok = 0;
  const results = await Promise.all(
    queries.map(async (rq) => {
      const r = await withTimeout<ZhihuSearchHit[] | typeof TIMEOUT>(zhihuSearch(rq.q, 8).catch(() => TIMEOUT), SEARCH_MS, TIMEOUT);
      const hits = r === TIMEOUT ? [] : (ok++, r);
      const top = [...hits].sort((a, b) => (b.votes ?? 0) - (a.votes ?? 0)).slice(0, 5);
      const guides: GuideText[] = top.map((h) => ({ title: h.title, text: h.excerpt, url: h.url, demo: h.demo }));
      return seedsFrom(guides, 'experience', rq.label);
    }),
  );
  // 合并：多组关键词都提到的地点排在前面
  const count = new Map<string, number>();
  const seedSources: Record<string, Source[]> = {};
  for (const r of results) {
    for (const id of r.seedIds) count.set(id, (count.get(id) ?? 0) + 1);
    for (const [id, list] of Object.entries(r.seedSources)) (seedSources[id] ??= []).push(...list.slice(0, 1));
  }
  const seedIds = [...count.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
  return { seedIds, seedSources, queries, reachable: ok > 0 };
}

/** 把用户自带的种子（收藏、攻略）和知乎规划出的种子合并，用户自带的优先 */
export function mergeSeeds(
  a: { seedIds?: string[]; seedSources?: Record<string, Source[]> },
  b: { seedIds: string[]; seedSources: Record<string, Source[]> },
): { seedIds: string[]; seedSources: Record<string, Source[]> } {
  const seedIds = [...new Set([...(a.seedIds ?? []), ...b.seedIds])];
  const seedSources: Record<string, Source[]> = { ...b.seedSources };
  for (const [id, list] of Object.entries(a.seedSources ?? {})) seedSources[id] = [...list, ...(seedSources[id] ?? [])];
  return { seedIds, seedSources };
}

/** 追星路线日：用知乎搜「澳门 + 明星 + 同款」，把高赞内容挂到路线第一站的出处里 */
export async function enrichIdolDays(plan: Plan): Promise<Plan> {
  const days = await Promise.all(
    plan.days.map(async (d) => {
      if (!d.idolRouteId) return d;
      const first = d.stops.findIndex((s) => s.idol && !s.idol.pass);
      if (first < 0) return d;
      const star = d.stops[first].idol!.star.replace(/[《》]/g, '');
      const hits = await withTimeout(zhihuSearch(`澳门 ${star} 同款 打卡`, 6).catch(() => [] as ZhihuSearchHit[]), SEARCH_MS, [] as ZhihuSearchHit[]);
      const top = [...hits].sort((a, b) => (b.votes ?? 0) - (a.votes ?? 0)).slice(0, 2);
      if (!top.length) return d;
      const stops = d.stops.map((s, i) =>
        i === first
          ? {
              ...s,
              sources: [
                ...s.sources,
                ...top.map((h) => ({ kind: 'experience' as const, title: `知乎 · ${star}同款：${h.title}`, url: h.url, fetchedAt: new Date().toISOString(), demo: h.demo })),
              ],
            }
          : s,
      );
      return { ...d, stops };
    }),
  );
  return { ...plan, days };
}

/**
 * 生成行程的完整流程：知乎规划种子 + 用户自带种子 → 生成 → 知乎经验补充。
 * 连不上知乎（没配置密钥、超时、报错）或强制离线时：直接用团队整理的推荐路线，不再等知乎。
 */
export async function planWithZhihu(
  prefs: Preferences,
  opts: { seedIds?: string[]; seedSources?: Record<string, Source[]>; popularity?: PopMap; offline?: boolean },
): Promise<Plan> {
  if (opts.offline || FORCE_OFFLINE) return generatePlan(prefs, { seedIds: opts.seedIds, seedSources: opts.seedSources, offline: true });
  const zs = await zhihuRouteSeeds(prefs).catch(() => ({ seedIds: [], seedSources: {}, queries: [], reachable: false }));
  const seeds = mergeSeeds(opts, zs);
  const plan = generatePlan(prefs, { ...seeds, popularity: opts.popularity, offline: !zs.reachable });
  if (!zs.reachable) return plan;
  return withTimeout(
    enrichPlan(plan).then(enrichIdolDays).catch(() => plan),
    ENRICH_MS,
    plan,
  );
}
