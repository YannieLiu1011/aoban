/**
 * 把一天（或几天）的旅程整理成知乎回答草稿。
 * 原则：只写用户真实记录的内容（打卡时间、随手记、备注）和行程里有出处的数据（发财车时刻表），
 * 不编造店名、价格、评价。没有打卡记录时明确提示「按计划生成，发之前请改成实际经历」。
 */
import { feedbackById } from './feedback';
import { findShuttle, node, toMin } from './shuttle';
import type { Plan, PlanDay, PlanStop, Preferences } from './types';

export interface DraftOptions {
  /** 要回答的知乎问题标题 */
  question?: string;
  /** 选中的天（下标） */
  days: number[];
  /** 在每站后面留「这里放照片」的位置 */
  photoSlots: boolean;
  /** 文末列出行程里参考过的知乎内容 */
  credits?: boolean;
  now?: Date;
}

/** 行程里参考过的知乎内容（卡片出处里的知乎链接），去重后最多 5 条 */
export function zhihuCredits(plan: Plan, dayIdx?: number[]): { title: string; url: string }[] {
  const days = dayIdx ? dayIdx.map((i) => plan.days[i]).filter(Boolean) : plan.days;
  const seen = new Set<string>();
  const out: { title: string; url: string }[] = [];
  for (const d of days)
    for (const st of d.stops)
      for (const src of st.sources) {
        if (!src.url || src.demo || !/zhihu\.com\/(question|p|answer|zvideo)/.test(src.url)) continue;
        const url = src.url.split('?')[0];
        if (seen.has(url)) continue;
        seen.add(url);
        out.push({ title: src.title.replace(/^知乎\s*·\s*[^：:]*[：:]\s*/, '').replace(/^游客经验[：:]\s*/, ''), url });
      }
  return out.slice(0, 5);
}

export interface Draft {
  /** 文末致谢的知乎内容条数 */
  credits?: number;
  text: string;
  /** 有多少站有真实打卡 */
  arrived: number;
  /** 一共写了多少条「新鲜信息」 */
  facts: number;
}

const ymd = (d: Date) => `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
const fromIso = (s?: string) => (s ? new Date(`${s}T12:00:00`) : undefined);

function who(prefs: Preferences): string {
  const t = prefs.tags;
  const parts: string[] = [];
  if (t.includes('elder') && t.includes('kids')) parts.push('带着家里老人小孩');
  else if (t.includes('elder')) parts.push('带着家里老人');
  else if (t.includes('kids')) parts.push('带着小孩');
  else if (t.includes('family')) parts.push('一家人');
  else if (t.includes('couple')) parts.push('和另一半');
  else if (t.includes('friends')) parts.push('和朋友');
  else if (t.includes('solo') && t.includes('female')) parts.push('女生一个人');
  else if (t.includes('solo')) parts.push('一个人');
  else if (t.includes('female')) parts.push('和朋友（女生）');
  if (t.includes('first')) parts.push('第一次去');
  return parts.join('、');
}

/** 草稿里的站名：没有具体餐厅的用餐写成「午餐（某地附近）」 */
function label(s: PlanStop): string {
  if (s.meal && !s.placeId) return s.name.zh.replace(/^(午餐|晚餐)\s*·\s*/, '$1（') + (s.name.zh.includes('·') ? '）' : '');
  return s.name.zh;
}

/** 草稿里显示的站：有打卡就只写打卡过的；没打卡就写整份计划 */
function visited(day: PlanDay): { stops: PlanStop[]; real: boolean } {
  // 打卡过的站 + 出发/返回口岸（路线要从口岸说起）
  const real = day.stops.filter((s) => s.arrivedAt || s.port);
  return day.stops.some((s) => s.arrivedAt) ? { stops: real, real: true } : { stops: day.stops.filter((s) => !(s.meal && !s.placeId)), real: false };
}

export function buildDraft(plan: Plan, prefs: Preferences, opts: DraftOptions): Draft {
  const now = opts.now ?? new Date();
  const days = opts.days.map((i) => plan.days[i]).filter(Boolean);
  const firstDate = fromIso(days.find((d) => d.date)?.date) ?? now;
  const arrived = days.reduce((n, d) => n + d.stops.filter((s) => s.arrivedAt).length, 0);
  const lines: string[] = [];
  const facts: string[] = [];

  // ── 开头
  const w = who(prefs);
  const head = arrived
    ? `${ymd(firstDate)}刚去过澳门${w ? `（${w}）` : ''}，玩了 ${days.length} 天。下面是实际走的路线和几条网上不太好找的新鲜信息，供参考。`
    : `准备${w ? `（${w}）` : ''}去澳门 ${days.length} 天，这是我排的路线，供参考。`;
  lines.push(opts.question ? `关于「${opts.question}」，${head}` : head);

  // ── 路线
  lines.push('', '【路线】');
  days.forEach((d, i) => {
    const { stops } = visited(d);
    const names = stops.map((s) => (s.port ? s.name.zh.replace(/^(从|回到)|出发$/g, '') : label(s))).join(' → ');
    lines.push(days.length > 1 ? `第 ${i + 1} 天：${names}` : names);
  });

  // ── 每一站
  lines.push('', '【每一站】');
  days.forEach((d, di) => {
    if (days.length > 1) lines.push(`· 第 ${di + 1} 天`);
    const { stops, real } = visited(d);
    stops.forEach((s) => {
      if (s.port && !s.arrivedAt && !s.note && !s.feedback?.length) return; // 口岸只在路线里出现
      const at = s.arrivedAt ?? s.start;
      const bits: string[] = [];
      const prev = d.stops[d.stops.indexOf(s) - 1];
      if (s.transport?.mode === 'shuttle' && prev) bits.push(`从${label(prev).replace(/^从|出发$/g, '')}坐免费发财车过去`);
      for (const id of s.feedback ?? []) {
        const f = feedbackById(id);
        if (f) {
          bits.push(f.say(''));
          facts.push(`${label(s)}：${f.say(at)}`);
        }
      }
      if (s.note?.trim()) bits.push(s.note.trim());
      lines.push(`${at} ${label(s)}${bits.length ? `：${bits.join('；')}。` : ''}`);
      if (opts.photoSlots && !s.port && !(s.meal && !s.placeId)) lines.push(`【这里放一张${label(s)}的照片】`);
    });
    if (!real) lines.push('（还没有打卡记录，以上是计划时间）');
  });

  // ── 发财车：行程里实际用到的线路，附时刻表出处
  const shuttleFacts: string[] = [];
  for (const d of days) {
    d.stops.forEach((s, i) => {
      const prev = d.stops[i - 1];
      if (!prev || prev.lat === undefined || s.lat === undefined || prev.lng === undefined || s.lng === undefined) return;
      if (s.transport?.mode !== 'shuttle' && !s.transport?.warn) return;
      const depart = toMin(prev.arrivedAt ?? prev.start) + prev.minutes;
      const r = findShuttle({ lat: prev.lat, lng: prev.lng }, { lat: s.lat, lng: s.lng }, depart);
      const leg = r.ok ?? r.closed;
      if (!leg) return;
      const line = `${node(leg.from)!.zh}→${node(leg.to)!.zh}的发财车大约 ${leg.freq[0]}–${leg.freq[1]} 分钟一班，服务时间 ${leg.hours[0]}–${leg.hours[1]}`;
      if (!shuttleFacts.includes(line)) shuttleFacts.push(line);
    });
  }

  if (facts.length || shuttleFacts.length) {
    const month = `${firstDate.getFullYear()}年${firstDate.getMonth() + 1}月`;
    lines.push('', `【新鲜信息（${month}实测）】`);
    facts.forEach((f) => lines.push(`· ${f}`));
    shuttleFacts.forEach((f) => lines.push(`· ${f}（时刻表会调整，以酒店现场为准）`));
  }

  // ── 致谢：行程里参考过的知乎内容
  const credits = opts.credits ? zhihuCredits(plan, opts.days) : [];
  if (credits.length) {
    lines.push('', '【排路线时参考过的知乎内容，感谢各位答主】');
    credits.forEach((c) => lines.push(`· ${c.title} ${c.url}`));
  }

  // ── 结尾
  lines.push(
    '',
    `以上是 ${firstDate.getFullYear()} 年 ${firstDate.getMonth() + 1} 月的情况，发财车班次、营业时间可能会变，以现场为准。路线是用「澳伴」排的，有问题欢迎评论区问我。`,
  );

  return { text: lines.join('\n'), arrived, facts: facts.length + shuttleFacts.length, credits: credits.length };
}

/** 按行程和偏好找知乎问题用的关键词 */
export function answerTopics(plan: Plan, prefs: Preferences): string[] {
  const t = prefs.tags;
  const topics: string[] = [];
  if (t.includes('first')) topics.push('第一次去澳门');
  topics.push('澳门一日游');
  if (t.includes('elder') || t.includes('relaxed')) topics.push('带老人去澳门');
  if (t.includes('kids')) topics.push('带孩子去澳门');
  if (t.includes('couple')) topics.push('情侣去澳门');
  if (t.includes('idol')) topics.push('澳门追星');
  if (t.includes('female') || t.includes('solo')) topics.push('女生一个人去澳门');
  if (t.includes('food')) topics.push('澳门美食');
  const port = plan.days[0]?.stops.find((s) => s.port);
  if (port) topics.push(`${port.name.zh.replace(/^(从|回到)/, '').replace(/出发$/, '')} 澳门`);
  if (plan.days.some((d) => d.stops.some((s) => s.transport?.mode === 'shuttle'))) topics.push('澳门发财车');
  return [...new Set(topics)].slice(0, 5);
}
