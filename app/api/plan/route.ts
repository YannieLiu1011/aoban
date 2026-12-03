import { FORCE_OFFLINE, planWithZhihu, withTimeout } from '@/lib/routeSeeds';
import { enrichPlan } from '@/lib/enrich';
import { getPopularity } from '@/lib/popularity';
import { cleanPrefs, json } from '@/lib/http';
import { generatePlan, retimeDay } from '@/lib/planner';
import { attachReminders } from '@/lib/reminders';
import type { Plan, Preferences, Source } from '@/lib/types';

export const dynamic = 'force-dynamic';

/**
 * POST { prefs, seedIds?, seedSources? }       → 生成新行程（含知乎经验）
 * POST { prefs, plan, refresh: true }          → 用户手动调整顺序/删除后，重算时间、交通和提醒
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as {
    prefs?: Partial<Preferences>;
    plan?: Plan;
    refresh?: boolean;
    seedIds?: string[];
    seedSources?: Record<string, Source[]>;
    /** 强制离线演示（页面地址带 ?offline=1） */
    offline?: boolean;
  };
  const prefs = cleanPrefs(body.prefs);
  if (body.refresh && body.plan) {
    const plan = attachReminders({ ...body.plan, days: body.plan.days.map(retimeDay), updatedAt: new Date().toISOString() }, prefs);
    return json({ plan });
  }
  const offline = Boolean(body.offline) || FORCE_OFFLINE;
  const pop = offline ? null : await withTimeout(getPopularity().catch(() => null), 6_000, null);
  // 按偏好里的每个选项分别搜知乎，找出提到的地点优先安排；追星路线也补上知乎同款内容。
  // 连不上知乎时用团队整理的推荐路线
  const plan = await planWithZhihu(prefs, { seedIds: body.seedIds, seedSources: body.seedSources, popularity: pop?.byId, offline });
  return json({ plan });
}
