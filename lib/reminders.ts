/**
 * 澳门实用提醒 + 夜间安全规则。
 * 提醒内容来自 data/knowledge.json（与知乎知识库同源），按行程自动挂到相关卡片上。
 */
import knowledge from '@/data/knowledge.json';
import { placeById } from './places';
import { SHUTTLE_SOURCE } from './shuttle';
import type { Plan, PlanStop, Preferences, Reminder, Source } from './types';

export const safetyOn = (prefs: Preferences) =>
  prefs.safetyMode ?? (prefs.tags.includes('solo') || prefs.tags.includes('female'));

/** 18:30 之后视为夜间 */
export const isNight = (hhmm: string) => hhmm >= '18:30';

const kbSource = (title: string, url?: string): Source => ({
  kind: 'knowledge',
  title: `澳伴知识库 · ${title}`,
  url,
  fetchedAt: new Date().toISOString(),
});

export function remindersFor(stop: PlanStop, ctx: { prefs: Preferences; isLastOfDay: boolean; prev?: PlanStop; month: number }): Reminder[] {
  const out: Reminder[] = [];
  const place = stop.placeId ? placeById(stop.placeId) : undefined;
  const night = isNight(stop.start);

  if (place?.indoor || place?.kind === 'casino-resort') {
    out.push({ id: 'smoking', level: 'info', text: { zh: '室内公共场所和巴士站 10 米内禁烟（电子烟也算），违者罚 1500 澳门元。', en: 'No smoking (incl. e-cigarettes) indoors in public places or within 10 m of bus stops; fine MOP 1,500.' }, source: kbSource('禁烟规定', knowledge.smoking.url) });
  }

  // 发财车：这一程坐发财车时提示免费、以现场为准；末班已过时提醒改打车
  if (stop.transport?.mode === 'shuttle') {
    out.push({
      id: 'shuttle',
      level: 'info',
      text: { zh: '发财车免费、不用买票，跟着酒店的「免费穿梭巴士」指示牌走；班次以现场为准。', en: 'Hotel shuttles are free — follow the "free shuttle bus" signs; times may change.' },
      source: { kind: 'knowledge', title: SHUTTLE_SOURCE.title, url: SHUTTLE_SOURCE.url, fetchedAt: SHUTTLE_SOURCE.checkedAt },
    });
  } else if (stop.transport?.warn) {
    out.push({
      id: 'shuttle-closed',
      level: 'warn',
      text: stop.transport.warn,
      source: { kind: 'knowledge', title: SHUTTLE_SOURCE.title, url: SHUTTLE_SOURCE.url, fetchedAt: SHUTTLE_SOURCE.checkedAt },
    });
  }

  // 小吃店、老字号：可能只收现金
  if (place?.snack || (place?.kind === 'food' && place.area !== 'cotai')) {
    out.push({
      id: 'cash',
      level: 'info',
      text: { zh: '老字号和小吃店有时只收现金，带点港币或澳门元零钱。', en: 'Old-style shops and snack stalls sometimes take cash only — carry some small notes.' },
      source: kbSource('货币与支付', knowledge.money.sources[0]?.url),
    });
  }

  if (place && !place.indoor && ctx.month >= 5 && ctx.month <= 10) {
    out.push({ id: 'typhoon', level: 'info', text: { zh: knowledge.typhoon.zh, en: knowledge.typhoon.en }, source: kbSource('台风信号', knowledge.typhoon.url) });
  }

  if (safetyOn(ctx.prefs)) {
    if (night && place && (!place.mainStreet || !place.nightOk)) {
      out.push({
        id: 'night-offstreet',
        level: 'safety',
        text: {
          zh: '这个地点不在主街，晚上照明可能不足。建议改到白天，或结伴前往。',
          en: 'This spot is off the main streets and may be poorly lit at night. Go in daylight or with company.',
        },
        source: kbSource('夜间安全'),
      });
    } else if (night) {
      out.push({ id: 'night-main', level: 'safety', text: knowledge.nightSafety.tips[0], source: kbSource('夜间安全') });
    }
    if (ctx.isLastOfDay && night) {
      out.push({
        id: 'night-return',
        level: 'safety',
        text: {
          zh: '回程提醒：提前查好末班巴士，或直接打车回酒店；出发前把行程发给朋友。',
          en: 'Getting back: check the last bus in advance or take a taxi, and share your plans with a friend.',
        },
        source: kbSource('夜间安全'),
      });
    }
  }
  return out;
}

/** 重新计算整份计划的提醒（每次生成或修改后调用） */
export function attachReminders(plan: Plan, prefs: Preferences, now = new Date()): Plan {
  const month = now.getMonth() + 1;
  return {
    ...plan,
    days: plan.days.map((d) => {
      // 禁烟、接驳车、台风这类通用提醒每天只在第一次出现的卡片上显示，避免刷屏
      const shown = new Set<string>();
      return {
        ...d,
        stops: d.stops.map((s, i) => ({
          ...s,
          reminders: remindersFor(s, {
            prefs,
            isLastOfDay: i === d.stops.length - 1,
            prev: d.stops.slice(0, i).reverse().find((x) => x.placeId),
            month,
          }).filter((r) => {
            if (r.level === 'safety' || r.level === 'warn') return true;
            if (shown.has(r.id)) return false;
            shown.add(r.id);
            return true;
          }),
        })),
      };
    }),
  };
}
