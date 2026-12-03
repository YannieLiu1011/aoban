/**
 * 用知乎搜索给行程卡片补上「游客经验」和出处。
 * 只保留确实提到这个地点的内容，并且优先用近两年的。
 */
import { findPlaces } from './places';
import type { Plan, PlanStop } from './types';
import { isLow, zhihuSearch, type ZhihuSearchHit } from './zhihu';

const now = () => new Date().toISOString();
const TWO_YEARS = 2 * 365 * 86400_000;
const FIVE_YEARS = 5 * 365 * 86400_000;

/** 去掉摘要里带具体年份或日期的活动信息（多半已经过时），保留一般性经验 */
const looksDated = (text: string) => /(19|20)\d{2}年|\d{1,2}月\d{1,2}日[—\-–~至到]/.test(text);

export function pickExperiences(placeId: string, hits: ZhihuSearchHit[], at = Date.now()): ZhihuSearchHit[] {
  const age = (h: ZhihuSearchHit) => (h.editedAt ? at - Date.parse(h.editedAt) : undefined);
  return hits
    .filter((h) => h.excerpt && findPlaces(`${h.title} ${h.excerpt}`).some((p) => p.id === placeId))
    .filter((h) => (age(h) ?? 0) < FIVE_YEARS)
    .sort((a, b) => {
      const fresh = (h: ZhihuSearchHit) => ((age(h) ?? TWO_YEARS) < TWO_YEARS ? 1 : 0);
      return fresh(b) - fresh(a) || (b.votes ?? 0) - (a.votes ?? 0);
    })
    .slice(0, 2);
}

async function enrichStop(stop: PlanStop): Promise<PlanStop> {
  if (!stop.placeId || stop.sources.some((s) => s.kind === 'experience')) return stop;
  try {
    const hits = await zhihuSearch(`澳门 ${stop.name.zh} 攻略 经验`, 8);
    const good = pickExperiences(stop.placeId, hits);
    if (!good.length) return stop;
    const tipHit = good.find((h) => !looksDated(h.excerpt));
    return {
      ...stop,
      // 示例模式下的摘要来自地点库本身，不重复展示；带具体日期的活动类摘要也不当作建议展示
      tips:
        tipHit && !tipHit.demo
          ? [...stop.tips, { zh: `游客经验：${tipHit.excerpt}`, en: `Traveller tip (in Chinese): ${tipHit.excerpt}` }]
          : stop.tips,
      sources: [
        ...stop.sources,
        ...good.map((h) => ({
          kind: 'experience' as const,
          title: h.author ? `${h.title} — ${h.author}` : h.title,
          url: h.url,
          fetchedAt: now(),
          demo: h.demo,
        })),
      ],
    };
  } catch {
    return stop; // 单个地点失败不影响整份计划
  }
}

export async function enrichPlan(plan: Plan): Promise<Plan> {
  if (await isLow('zhihu_search')) return plan;
  const days = await Promise.all(plan.days.map(async (d) => ({ ...d, stops: await Promise.all(d.stops.map(enrichStop)) })));
  return { ...plan, days };
}

export { enrichStop };
