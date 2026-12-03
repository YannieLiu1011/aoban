/**
 * 识别用户这句话想做什么：生成路线、改计划，还是提问。
 * 先用规则（稳定、零成本），规则识别不了的「改计划」类句子再交给大模型。
 */
import { llmJson } from './llm';
import { findPlaces, findPorts, inferTags } from './places';
import type { Plan, PrefTag } from './types';

export type Slot = 'morning' | 'afternoon' | 'evening';

export type Intent =
  | { kind: 'generate'; days?: number }
  | { kind: 'move'; placeId: string; day: number; slot?: Slot }
  | { kind: 'remove'; placeId: string }
  | { kind: 'add'; placeId: string; day?: number }
  | { kind: 'relax'; day: number; part?: 'morning' | 'afternoon' }
  | { kind: 'rain'; day?: number }
  | { kind: 'ask' };

const CN_NUM: Record<string, number> = { 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5 };
function dayNum(text: string): number | undefined {
  const m = text.match(/第\s*([一二三四五\d])\s*天|day\s*(\d)/i);
  if (m) return (CN_NUM[m[1]] ?? Number(m[1] ?? m[2])) - 1;
  if (/明天|tomorrow/i.test(text)) return 1;
  if (/今天|today/i.test(text)) return 0;
  return undefined;
}
function slotOf(text: string): Slot | undefined {
  if (/上午|早上|morning/i.test(text)) return 'morning';
  if (/下午|afternoon/i.test(text)) return 'afternoon';
  if (/晚上|夜里|傍晚|evening|night/i.test(text)) return 'evening';
  return undefined;
}

export function ruleIntent(text: string, hasPlan: boolean): Intent | null {
  const t = text.trim();
  const places = findPlaces(t);
  const day = dayNum(t);

  const gen = t.match(/(生成|规划|安排|做|排|来).{0,6}?(([一二三四五\d])\s*天)?.{0,4}(行程|路线|计划)|plan (my|a) trip|make (a|an) itinerary/i);
  const trip = /(玩|逛|游|待)\s*([一二三四五\d]|半)\s*(天|日)|一日游|[一二三四五\d]\s*天\s*[一二三四五\d]?\s*夜?\s*游/.test(t);
  if ((gen && !places.length) || (trip && (!places.length || findPorts(t).start))) {
    const n = t.match(/([一二三四五\d])\s*(天|日)/);
    return { kind: 'generate', days: n ? CN_NUM[n[1]] ?? Number(n[1]) : undefined };
  }
  if (!hasPlan) return null;

  if (/下雨|台风|风球|rain|typhoon/i.test(t) && /换|改|怎么办|调整|swap|change/i.test(t)) return { kind: 'rain', day };

  if (/轻松|太累|少一点|放松|悠闲|lighter|relax|less/i.test(t) && day !== undefined && !places.length) {
    const s = slotOf(t);
    return { kind: 'relax', day, part: s === 'evening' ? undefined : s };
  }

  if (places.length) {
    const p = places[0];
    if (/删|去掉|不去|取消|remove|drop|skip/i.test(t)) return { kind: 'remove', placeId: p.id };
    if (/挪|移|换到|改到|放到|调到|move/i.test(t) && day !== undefined) return { kind: 'move', placeId: p.id, day, slot: slotOf(t) };
    if (/加|添|想去|也去|add|include/i.test(t)) return { kind: 'add', placeId: p.id, day };
  }
  return null;
}

/** 规则识别不了时，用大模型判断（未配置大模型则视为提问） */
export async function detectIntent(text: string, plan: Plan | null): Promise<Intent> {
  const rule = ruleIntent(text, Boolean(plan));
  if (rule) return rule;
  if (!plan || !/挪|移|删|去掉|加|换|改|调整|轻松|少|多|move|remove|add|swap|change/i.test(text)) return { kind: 'ask' };
  const summary = plan.days
    .map((d, i) => `第${i + 1}天：${d.stops.filter((s) => s.placeId).map((s) => `${s.name.zh}(${s.placeId})`).join('、')}`)
    .join('\n');
  const out = await llmJson<Intent>(
    `你是行程编辑助手。根据用户的话，输出要执行的操作。可选 kind：move(placeId, day 从 0 开始, slot: morning|afternoon|evening)、remove(placeId)、add(placeId, day?)、relax(day, part?)、rain(day?)、ask（只是提问）。placeId 必须来自给出的计划。`,
    `当前计划：\n${summary}\n\n用户：${text}`,
  );
  return out && typeof out.kind === 'string' ? out : { kind: 'ask' };
}

/** 从对话里提取偏好：标签 + 自由描述（如「不吃辣」） */
export function extractPreferences(text: string): { tags: PrefTag[]; notes: string[]; startPort?: string; endPort?: string } {
  // 只从讲自己情况的话里学偏好（「我是女生」「我们带老人」「我喜欢拍照」），单纯的提问（「大三巴几点人少？」）不改偏好
  const aboutMe = /我|咱|带(着)?(老人|父母|爸妈|长辈|孩子|小孩|娃)|喜欢|偏好|想要|\bI\b|\bwe\b|\bmy\b/i.test(text);
  const tags = aboutMe ? inferTags(text) : [];
  if (aboutMe && /女生|女孩|girl|woman/i.test(text)) tags.push('female');
  if (aboutMe && /一个人|独自|solo|alone/i.test(text)) tags.push('solo', 'trip');
  const notes = Array.from(text.matchAll(/(我?(不吃|不喝|不喜欢|怕|过敏|喜欢|想要|预算)[^，。,.!！?？]{1,15})/g)).map((m) => m[1].replace(/^我/, ''));
  const ports = findPorts(text);
  return { tags: Array.from(new Set(tags)), notes, startPort: ports.start, endPort: ports.end };
}
