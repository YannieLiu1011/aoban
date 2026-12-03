/**
 * 把助手的长回答压成一张「要点卡」：一句结论 + 最多 4 个带图标的要点 + 一条注意事项。
 * 规则版本（前后端都能用、不需要网络）；服务端如果配置了大模型，会先试着让模型压缩，
 * 但模型输出里的数字必须都能在原文里找到，否则退回规则版本，保证不编造。
 */
import type { AnswerCard, CardPoint } from './types';

const ICONS: [RegExp, string, string][] = [
  [/999|报警|求助|急救|报失|领事/, '☎️', '求助'],
  [/罚款|违者|禁止|禁烟|闯红灯|不要|小心|注意|警惕|骗|安全|危险|夜间|天黑/, '🛡', '注意'],
  [/澳门元|MOP|港币|人民币|元|免费|价格|收费|费用|门票|车费|起步/, '💰', '费用'],
  [/发财车|巴士|公交|的士|打车|出租|轻轨|步行|走路|地铁|船|口岸|过关|接驳/, '🚌', '交通'],
  [/\d{1,2}[:：]\d{2}|点前|点后|小时|分钟|营业|开放|开门|关门|末班|时间|傍晚|晚上|早上/, '⏰', '时间'],
  [/吃|餐|美食|小吃|葡挞|猪扒包|茶餐厅|粥|面|甜品|饭/, '🍜', '吃'],
  [/拍照|打卡|机位|日落|夜景|灯光|喷泉/, '📸', '拍照'],
  [/排队|人多|人少|避开|错峰|周末|节假日/, '👥', '人流'],
  [/酒店|住宿|入住|行李/, '🏨', '住宿'],
];

const clean = (s: string) =>
  s
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, '$1')
    .replace(/^#{1,6}\s+/, '')
    .replace(/^\s*(?:[-*•·]|\d+[.、)]|[①②③④⑤⑥⑦⑧⑨])\s*/, '')
    .trim();

/** 截到句子边界，最多 max 个字 */
function clip(s: string, max: number): string {
  if (s.length <= max) return s.replace(/[。；;，,]$/, '');
  const cut = s.slice(0, max + 1);
  const at = Math.max(cut.lastIndexOf('。'), cut.lastIndexOf('；'), cut.lastIndexOf('，'));
  return (at > max * 0.5 ? cut.slice(0, at) : s.slice(0, max)) + '…';
}

export function iconFor(text: string): { icon: string; title: string } {
  for (const [re, icon, title] of ICONS) if (re.test(text)) return { icon, title };
  return { icon: '📍', title: '要点' };
}

/** 一段文字里的关键数字（金额、时间、时长），卡片上加粗显示 */
export const KEY_NUM = /(\d+(?:\.\d+)?\s*(?:澳门元|澳元|MOP|港币|港元|元|分钟|小时|公里|米|站|号)|\d{1,2}[:：]\d{2}(?:\s*[-–~至]\s*\d{1,2}[:：]\d{2})?)/g;

export function summarize(text: string): AnswerCard | null {
  const body = text
    .replace(/\r/g, '')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !/^(-{3,}|\*{3,})$/.test(l));
  if (!body.length) return null;
  const isBullet = (l: string) => /^\s*(?:[-*•·]|\d+[.、)]|[①②③④⑤⑥⑦⑧⑨])\s*/.test(l);
  const isHead = (l: string) => /^#{1,6}\s/.test(l) || /^\*\*[^*]{1,16}\*\*[:：]?$/.test(l);
  const sentences = (s: string) => s.split(/(?<=[。！？!?])/).map((x) => x.trim()).filter(Boolean);

  const paras = body.filter((l) => !isBullet(l) && !isHead(l)).map(clean).filter(Boolean);
  const bullets = body.filter(isBullet).map(clean).filter((l) => l.length > 3);

  const first = paras[0] ? sentences(paras[0])[0] : bullets[0];
  if (!first) return null;
  const headline = clip(first.replace(/^(你好|您好)[，,！!]?/, ''), 46);

  // 要点：优先用列表项，不够再用正文句子
  const pool = [...bullets, ...paras.flatMap(sentences).filter((s) => s !== first)];
  const points: CardPoint[] = [];
  const usedTitles = new Map<string, number>();
  for (const raw of pool) {
    if (points.length >= 4) break;
    if (raw.length < 6 || raw.startsWith('澳伴知识库补充')) continue;
    let title = '';
    let txt = raw;
    const m = raw.match(/^([^：:，。]{2,10})[：:]\s*(.+)$/);
    if (m) {
      title = m[1];
      txt = m[2];
    }
    const ic = iconFor(raw);
    if (!title) title = ic.title;
    const n = usedTitles.get(title) ?? 0;
    if (n >= 1 && !m) continue; // 同一类要点最多一条（有小标题的除外）
    usedTitles.set(title, n + 1);
    points.push({ icon: ic.icon, title: clip(title, 8), text: clip(txt, 44) });
  }

  const warnSrc = [...bullets, ...paras.flatMap(sentences)].find((s) => /罚款|违者|禁止|千万|切记|小心|别|不要|警惕/.test(s) && !points.some((p) => s.includes(p.text.replace(/…$/, ''))));
  const warn = warnSrc ? clip(clean(warnSrc), 40) : undefined;

  if (!points.length && !warn && text.length < 80) return null; // 本来就很短，不用卡片
  return { headline, points, warn };
}

/** 模型压缩结果的校验：数字都要在原文里出现过 */
export function cardFaithful(card: AnswerCard, source: string): boolean {
  const all = [card.headline, card.warn ?? '', ...card.points.flatMap((p) => [p.title, p.text])].join(' ');
  const nums = all.match(/\d+(?:\.\d+)?/g) ?? [];
  const src = source.replace(/\s/g, '');
  return nums.every((n) => src.includes(n));
}
