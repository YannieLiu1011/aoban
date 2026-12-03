/**
 * 每个景点、餐厅的「知乎怎么说」和「避坑提醒」。
 * - 避坑：用知乎搜索查「澳门 + 地点 + 避坑」「地点 + 排队 人多」，从内容里挑出提到排队、只收现金、休息日、
 *   爬坡、价格等的原句，每条都带知乎原文链接（搜索额度宽裕，自动加载）；
 * - 知乎怎么说：用知乎直答把这个地点最值得注意的事总结成一两句，配上知乎高赞内容作出处（直答额度少，点开才查）。
 * 结果按地点缓存 3 天（内存 + .cache/insights.json），路演前可以用 /api/insight?warm=1 预先查好必去景点。
 * 连不上知乎时用澳伴整理的资料（地点库、团队推荐路线的备注）生成，并标明不是知乎实时内容。
 */
import fs from 'node:fs';
import path from 'node:path';
import { CURATED_SETS } from './curated';
import { IDOL_ROUTES } from './idol';
import { ALIASES, findPlaces, PLACES } from './places';
import { ZHIHU_CONFIGURED, zhida, zhihuSearch, type ZhihuSearchHit } from './zhihu';

export interface InsightWarn {
  /** 标签：排队、只收现金、休息日… */
  tag: string;
  /** 原句（已截短） */
  text: string;
  url?: string;
  title?: string;
  /** 来自澳伴整理的资料，不是知乎内容 */
  local?: boolean;
  demo?: boolean;
}

export interface InsightSource {
  title: string;
  url: string;
  author?: string;
  votes?: number;
  /** 摘要第一句，直答不可用时当作总结 */
  excerpt?: string;
  demo?: boolean;
}

export interface Insight {
  name: string;
  warns: InsightWarn[];
  /** 知乎怎么说 */
  summary?: string;
  /** zhida = 知乎直答总结；excerpt = 摘自知乎回答；local = 澳伴整理（离线） */
  summaryFrom?: 'zhida' | 'excerpt' | 'local';
  sources: InsightSource[];
  demo?: boolean;
  at: number;
}

// ───────────────────────── 名字清洗 ─────────────────────────
/** 「午餐：黄枝记（议事亭前地店）」→「黄枝记」；「大三巴牌坊 + 恋爱巷」→「大三巴牌坊」 */
export function cleanName(raw: string): string {
  return raw
    .replace(/^(早餐|午餐|晚餐|小吃|傍晚|晚上|上午|下午)(（可选）)?[:：]\s*/, '')
    .replace(/[（(][^）)]*[）)]/g, '')
    .split(/\s*[+＋、·]\s*|\s*\/\s*/)[0]
    .replace(/^(从|回到)|出发$/g, '')
    .trim();
}

// ───────────────────────── 避坑规则 ─────────────────────────
const WARN_RULES: [string, RegExp][] = [
  ['排队', /排队|排长队|等位|等了.{0,4}(分钟|小时)|人山人海|人很多|人超多|人太多|爆满|挤爆|很挤/],
  ['只收现金', /只收现金|不能刷卡|不收卡|只能现金|要带现金|收现金/],
  ['营业时间', /周[一二三四五六日天]休|逢周[一二三四五六日天]|休息日|定休|闭馆|不开门|关门早|营业时间短|才营业|才开门/],
  ['爬坡台阶', /台阶|爬坡|斜坡|上坡|陡|很累|腿软/],
  ['价格', /太贵|偏贵|很贵|宰客|性价比(低|不高)|不值|溢价|坑钱/],
  ['天气', /暴晒|没有遮挡|没遮挡|很晒|下雨天|台风/],
  ['踩雷', /避坑|踩雷|别去|不建议|不推荐|失望|一般般|网红店|名不副实/],
  ['最佳时间', /早点去|一早去|开门就去|日落|晚上去更|避开(周末|节假日|中午|下午)|(早上|上午|傍晚|晚上|下午)\s*[\d一二三四五六七八九十]{0,3}\s*点?\s*(前|后|以后|之前)?\s*(去|来|人(较|比较|会)?少)/],
];

function sentences(text: string): string[] {
  return text
    .replace(/<[^>]+>/g, '')
    .split(/[。！？!?\n；;]+/)
    .map((s) => s.replace(/^[\s,，、…\-—]+|[\s,，、…]+$/g, ''))
    .filter((s) => s.length >= 6);
}

const clip = (s: string, n = 46) => (s.length > n ? `${s.slice(0, n)}…` : s);

/** 从一段文字里挑出避坑句子 */
function warnsFromText(text: string, mentions: (s: string) => boolean, base: Omit<InsightWarn, 'tag' | 'text'>): InsightWarn[] {
  const out: InsightWarn[] = [];
  for (const s of sentences(text)) {
    const rule = WARN_RULES.find(([, re]) => re.test(s));
    if (!rule || !mentions(s)) continue;
    out.push({ tag: rule[0], text: clip(s), ...base });
  }
  return out;
}

/** 同一种提醒只留一条，最多 4 条；踩雷、排队这类更重要的排前面 */
function pickWarns(all: InsightWarn[]): InsightWarn[] {
  const order = WARN_RULES.map(([t]) => t);
  const prio = ['踩雷', '排队', '只收现金', '营业时间', '价格', '爬坡台阶', '天气', '最佳时间'];
  const seen = new Set<string>();
  return all
    .filter((w) => (seen.has(w.tag) ? false : (seen.add(w.tag), true)))
    .sort((a, b) => prio.indexOf(a.tag) - prio.indexOf(b.tag) || order.indexOf(a.tag) - order.indexOf(b.tag))
    .slice(0, 4);
}

/** 句子和这个地点有关：提到了名字，或者这篇内容本身就是讲这个地点的 */
function relevance(name: string, hit: ZhihuSearchHit) {
  const short = name.length > 3 ? name.slice(0, 3) : name;
  const aboutIt = hit.title.includes(short) || findPlaces(hit.title).some((p) => p.name.zh.includes(short));
  return (s: string) => aboutIt || s.includes(short);
}

/** 从知乎搜索结果里挑出这个地点的避坑提醒（每条带原文链接） */
export function extractWarns(name: string, hits: ZhihuSearchHit[]): InsightWarn[] {
  return pickWarns(hits.flatMap((h) => warnsFromText(`${h.excerpt} ${h.text ?? ''}`, relevance(name, h), { url: h.url, title: h.title, demo: h.demo })));
}

// ───────────────────────── 缓存 ─────────────────────────
const TTL = 3 * 86400_000;
const FILE = path.join(process.cwd(), '.cache', 'insights.json');
type Store = Record<string, Insight>;
let store: Store | null = null;

function load(): Store {
  if (store) return store;
  try {
    store = JSON.parse(fs.readFileSync(FILE, 'utf8')) as Store;
  } catch {
    store = {};
  }
  return store;
}
function save() {
  try {
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    fs.writeFileSync(FILE, JSON.stringify(store ?? {}));
  } catch {
    /* 只读环境（如部分云函数）就只用内存缓存 */
  }
}
const fresh = (x?: Insight) => x && Date.now() - x.at < TTL && !x.demo;

// ───────────────────────── 离线：澳伴整理的资料 ─────────────────────────
function localInsight(name: string): Insight {
  // 只认名字完全对得上的地点（「路环码头面馆」不能当成「路环市区」）
  const place = PLACES.find((p) => p.name.zh === name || (ALIASES[p.id] ?? []).includes(name));
  const texts: string[] = [];
  if (place) texts.push(place.blurb.zh, place.quietTip?.zh ?? '');
  for (const set of Object.values(CURATED_SETS))
    for (const r of set.routes) for (const p of r.points) if (p.note && cleanName(p.name) === name) texts.push(p.note);
  for (const r of IDOL_ROUTES) for (const p of r.points) if (p.note && cleanName(p.name) === name) texts.push(p.note);
  const all = texts.flatMap((t) => warnsFromText(t, () => true, { local: true }));
  const summary = place ? `${place.blurb.zh}${place.quietTip ? ` ${place.quietTip.zh}` : ''}` : texts.find(Boolean);
  return { name, warns: pickWarns(all), summary: summary ? clip(summary, 90) : undefined, summaryFrom: 'local', sources: [], demo: true, at: Date.now() };
}

// ───────────────────────── 在线：知乎 ─────────────────────────
async function searchHits(name: string): Promise<ZhihuSearchHit[]> {
  const [a, b] = await Promise.all([
    zhihuSearch(`澳门 ${name} 避坑`, 8).catch(() => [] as ZhihuSearchHit[]),
    zhihuSearch(`澳门 ${name} 排队 人多`, 8).catch(() => [] as ZhihuSearchHit[]),
  ]);
  const seen = new Set<string>();
  return [...a, ...b].filter((h) => h.url && (seen.has(h.url) ? false : (seen.add(h.url), true)));
}

/** 只查避坑（知乎搜索，不用直答） */
export async function getWarns(rawName: string, offline = false): Promise<Insight> {
  const name = cleanName(rawName);
  const db = load();
  if (fresh(db[name])) return db[name];
  if (offline || !ZHIHU_CONFIGURED) return localInsight(name);
  const hits = await searchHits(name);
  if (!hits.length) return localInsight(name);
  const warns = extractWarns(name, hits);
  const sources = [...hits]
    .filter((h) => relevance(name, h)(h.excerpt))
    .sort((x, y) => (y.votes ?? 0) - (x.votes ?? 0))
    .slice(0, 3)
    .map((h) => ({ title: h.title, url: h.url, author: h.author, votes: h.votes, excerpt: clip(sentences(h.excerpt)[0] ?? '', 80), demo: h.demo }));
  const prev = db[name];
  db[name] = { name, warns, sources, summary: prev?.summary, summaryFrom: prev?.summaryFrom, at: Date.now() };
  save();
  return db[name];
}

/** 完整的「知乎怎么说」：避坑 + 直答总结 + 出处 */
export async function getInsight(rawName: string, offline = false): Promise<Insight> {
  const name = cleanName(rawName);
  const base = await getWarns(name, offline);
  if (base.demo || base.summaryFrom === 'zhida') return base;
  let summary = '';
  let from: Insight['summaryFrom'] = 'excerpt';
  try {
    const r = await zhida(`去澳门「${name}」最值得注意的 2 件事是什么？比如什么时候去、要不要排队、怎么拍、怎么去。用不超过 60 个字回答，直接说重点，不要客套。`);
    summary = r.answer.replace(/\*\*|#+\s*/g, '').replace(/\s+/g, ' ').trim();
    if (summary && !r.demo) from = 'zhida';
  } catch {
    /* 直答没额度或出错：用高赞回答的第一句 */
  }
  if (!summary || from !== 'zhida') {
    summary = base.sources.find((x) => x.excerpt)?.excerpt ?? base.warns[0]?.text ?? '';
    from = 'excerpt';
  }
  const db = load();
  db[name] = { ...base, summary: clip(summary, 110), summaryFrom: from, at: Date.now() };
  save();
  return db[name];
}

/** 路演前预热：必去景点 + 团队推荐路线里的核心点 */
export function warmList(): string[] {
  const names = new Set<string>(['大三巴牌坊', '威尼斯人', '巴黎人', '伦敦人', '永利皇宫', '官也街', '龙环葡韵', '议事亭前地']);
  for (const set of Object.values(CURATED_SETS)) for (const r of set.routes) for (const p of r.points) if (p.core) names.add(cleanName(p.name));
  return [...names];
}
