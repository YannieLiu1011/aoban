/**
 * 知乎开放能力代理层 —— 所有知乎接口只在服务端调用，密钥绝不进入前端。
 *
 * 接口依据：zhihu-cli Skill 0.7.5 附带的 references/http-api.md、user-api.md。
 * 配置了 ZHIHU_ACCESS_SECRET 时走真实接口；未配置时自动进入「示例数据模式」，
 * 示例结果都带 demo: true，界面上会标注「示例」。
 *
 * PDF 解析依据知乎开放平台「PDF 解析 API」文档（异步任务）。
 */
import placesData from '@/data/places.json';
import knowledge from '@/data/knowledge.json';
import type { Place, QuotaInfo, SuggestedQuestion } from './types';

const places = placesData.places as Place[];

const BASE = process.env.ZHIHU_API_BASE || 'https://developer.zhihu.com';
const SECRET = process.env.ZHIHU_ACCESS_SECRET || '';
export const ZHIHU_CONFIGURED = Boolean(SECRET);

export class ZhihuError extends Error {
  constructor(public code: number, message: string) {
    super(message);
  }
  /** 30001 频率或额度限制、30002 配额限制 */
  get limited() {
    return this.code === 30001 || this.code === 30002;
  }
}

// ───────────────────────── 对外数据结构 ─────────────────────────
export interface ZhihuSearchHit {
  title: string;
  url: string;
  excerpt: string;
  author?: string;
  votes?: number;
  authority?: number;
  /** 最后编辑时间 ISO */
  editedAt?: string;
  /** 未截断的正文摘要，用于统计提到的地点 */
  text?: string;
  demo?: boolean;
}
export interface WebSearchHit {
  title: string;
  url: string;
  summary: string;
  site?: string;
  publishedAt?: string;
  demo?: boolean;
}
export interface HotItem {
  title: string;
  url: string;
  excerpt: string;
  thumbnail?: string;
  demo?: boolean;
}
export interface ZhidaResult {
  answer: string;
  demo?: boolean;
}
export interface FavoriteItem {
  title: string;
  url: string;
  excerpt: string;
  folder?: string;
  demo?: boolean;
}
export interface KbChunk {
  text: string;
  title: string;
  url?: string;
  demo?: boolean;
}

// ───────────────────────── 底层请求 ─────────────────────────
interface Envelope<T> {
  Code: number;
  Message: string;
  Data: T;
}

async function zget<T>(path: string, query: Record<string, string | number | undefined>, oauthToken?: string): Promise<T> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== '') qs.set(k, String(v));
  return zfetch<T>(`${path}${qs.size ? `?${qs}` : ''}`, { method: 'GET' }, oauthToken);
}

async function zpost<T>(path: string, body: unknown): Promise<T> {
  return zfetch<T>(path, { method: 'POST', body: JSON.stringify(body) });
}

async function zfetch<T>(path: string, init: RequestInit, oauthToken?: string): Promise<T> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${SECRET}`,
    'X-Request-Timestamp': String(Math.floor(Date.now() / 1000)),
    'Content-Type': 'application/json',
  };
  if (oauthToken) headers['X-OAuth-Token'] = oauthToken;
  const res = await fetch(`${BASE}${path}`, { ...init, headers, cache: 'no-store', signal: AbortSignal.timeout(30_000) });
  // Int64 字段（收藏夹 UrlToken 等）可能超过 JS 安全整数范围，解析前转成字符串，避免精度丢失
  const text = (await res.text()).replace(/"(UrlToken|KnowledgeBaseID|NextOffset)"\s*:\s*(\d{15,})/g, '"$1":"$2"');
  let json: Envelope<T>;
  try {
    json = JSON.parse(text) as Envelope<T>;
  } catch {
    throw new ZhihuError(res.status, `知乎接口返回了非 JSON 内容（HTTP ${res.status}）`);
  }
  if (json.Code !== 0) throw new ZhihuError(json.Code, json.Message || `知乎接口错误 ${json.Code}`);
  return json.Data;
}

const stripEm = (s: string) => s.replace(/<\/?em>/g, '');
const clip = (s: string, n = 140) => (s.length > n ? `${s.slice(0, n)}…` : s);
const zhihuSearchUrl = (q: string) => `https://www.zhihu.com/search?type=content&q=${encodeURIComponent(q)}`;
const hostOf = (u: string) => {
  try {
    return new URL(u).hostname;
  } catch {
    return undefined;
  }
};

const TAG_WORDS: Record<string, string> = {
  history: '历史', quiet: '人少', food: '美食', photo: '拍照', nature: '海边', relaxed: '轻松', family: '亲子',
};
/** 示例模式：查询里提到某个区域时返回这个区域的地点 */
const AREA_WORDS: [RegExp, string[]][] = [
  [/澳门半岛|世遗/, ['peninsula-center', 'peninsula-south', 'peninsula-east']],
  [/氹仔|路氹/, ['taipa', 'cotai']],
  [/路环/, ['coloane']],
];

// ───────────────────────── 1. 知乎搜索 ─────────────────────────
interface SearchItemRaw {
  Title: string;
  ContentText: string;
  Url: string;
  AuthorName?: string;
  VoteUpCount?: number;
  AuthorityLevel?: string;
  EditTime?: number;
}

export async function zhihuSearch(query: string, count = 5): Promise<ZhihuSearchHit[]> {
  if (ZHIHU_CONFIGURED) {
    const data = await zget<{ Items: SearchItemRaw[] }>('/api/v1/content/zhihu_search', { Query: query, Count: Math.min(count, 10) });
    return (data.Items ?? []).map((i) => ({
      title: stripEm(i.Title),
      url: i.Url,
      excerpt: clip(stripEm(i.ContentText)),
      author: i.AuthorName,
      votes: i.VoteUpCount,
      authority: Number(i.AuthorityLevel) || undefined,
      editedAt: i.EditTime ? new Date(i.EditTime * 1000).toISOString() : undefined,
      text: stripEm(i.ContentText),
    }));
  }
  const hits = places
    .filter(
      (p) =>
        query.includes(p.name.zh) ||
        p.tags.some((t) => query.includes(TAG_WORDS[t] ?? '___')) ||
        AREA_WORDS.some(([re, areas]) => re.test(query) && areas.includes(p.area)),
    )
    .slice(0, count)
    .map((p) => ({
      title: `${p.name.zh}怎么玩？游客经验汇总（示例）`,
      url: zhihuSearchUrl(`澳门 ${p.name.zh}`),
      excerpt: p.quietTip?.zh ?? p.blurb.zh,
      demo: true,
    }));
  return hits.length
    ? hits
    : [{ title: `${query}（示例搜索结果）`, url: zhihuSearchUrl(query), excerpt: '接入知乎搜索后，这里会显示真实的回答摘要。', demo: true }];
}

// ───────────────────────── 2. 全网搜索 ─────────────────────────
export async function webSearch(query: string, count = 5, opts: { realtime?: boolean; sinceDays?: number } = {}): Promise<WebSearchHit[]> {
  if (ZHIHU_CONFIGURED) {
    const filter = opts.sinceDays ? `publish_time>=${Math.floor(Date.now() / 1000) - opts.sinceDays * 86400}` : undefined;
    const data = await zget<{ Items: SearchItemRaw[] }>('/api/v1/content/global_search', {
      Query: query,
      Count: Math.min(count, 20),
      SearchDB: opts.realtime ? 'realtime' : 'all',
      Filter: filter,
    });
    return (data.Items ?? []).map((i) => ({
      title: stripEm(i.Title),
      url: i.Url,
      summary: clip(stripEm(i.ContentText), 160),
      site: hostOf(i.Url),
      publishedAt: i.EditTime ? new Date(i.EditTime * 1000).toISOString() : undefined,
    }));
  }
  return [
    {
      title: `${query}（示例：接入全网搜索后显示官方网站和新闻）`,
      url: 'https://www.macaotourism.gov.mo',
      summary: '示例数据。真实结果会附上来源网站和发布时间。',
      site: 'www.macaotourism.gov.mo',
      demo: true,
    },
  ];
}

// ───────────────────────── 3. 知乎热榜（每小时拉一次，所有用户共享）─────────────────────────
let hotCache: { at: number; items: HotItem[] } | null = null;
export async function hotList(): Promise<HotItem[]> {
  if (hotCache && Date.now() - hotCache.at < 3600_000) return hotCache.items;
  let items: HotItem[];
  if (ZHIHU_CONFIGURED) {
    const data = await zget<{ Items: { Title: string; Url: string; ThumbnailUrl: string; Summary: string }[] }>(
      '/api/v1/content/hot_list',
      { Limit: 30 },
    );
    items = (data.Items ?? []).map((i) => ({ title: i.Title, url: i.Url, excerpt: clip(i.Summary), thumbnail: i.ThumbnailUrl || undefined }));
  } else {
    items = [
      { title: '第一次去澳门，有哪些人少又有历史感的地方？（示例）', url: zhihuSearchUrl('澳门 人少 历史'), excerpt: '示例热议话题。', demo: true },
      { title: '一个女生独自去澳门旅行要注意什么？（示例）', url: zhihuSearchUrl('女生 独自 澳门'), excerpt: '示例热议话题。', demo: true },
      { title: '大湾区周末短途游，澳门值得去吗？（示例）', url: zhihuSearchUrl('大湾区 周末 澳门'), excerpt: '示例热议话题。', demo: true },
      { title: '如何评价某部新上映的电影？（示例，与本应用无关，会被过滤）', url: 'https://www.zhihu.com/hot', excerpt: '', demo: true },
    ];
  }
  hotCache = { at: Date.now(), items };
  return items;
}

// ───────────────────────── 4. 知乎直答（OpenAI 兼容）─────────────────────────
export async function zhida(question: string, history: { role: 'user' | 'assistant'; content: string }[] = []): Promise<ZhidaResult> {
  if (ZHIHU_CONFIGURED) {
    const res = await fetch(`${BASE}/v1/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${SECRET}`,
        'X-Request-Timestamp': String(Math.floor(Date.now() / 1000)),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'zhida-fast-1p5',
        messages: [...history.slice(-6), { role: 'user', content: question }],
        stream: false,
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(60_000),
    });
    const json = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
      error?: { message: string; code?: string };
    };
    if (json.error) throw new ZhihuError(res.status, json.error.message);
    return { answer: json.choices?.[0]?.message?.content ?? '' };
  }
  const kb = await kbSearch(question);
  const hit = places.find((p) => question.includes(p.name.zh));
  const parts: string[] = [];
  if (hit) parts.push(`${hit.name.zh}：${hit.blurb.zh}${hit.quietTip ? `${hit.quietTip.zh}。` : ''}`);
  if (kb.length) parts.push(kb[0].text);
  if (!parts.length) parts.push('这是示例模式下的回答。接入知乎直答后，这里会给出基于知乎内容、带出处的回答。');
  return { answer: parts.join('\n\n'), demo: true };
}

// ───────────────────────── 5. 问题发现 ─────────────────────────
/**
 * 用主题模式（传 Query）：画像模式用的是 Access Secret 所属账号的画像，不是当前用户。
 */
export async function discoverQuestions(topic: string, count = 4): Promise<SuggestedQuestion[]> {
  if (ZHIHU_CONFIGURED) {
    const data = await zget<{ Items: { Title: string; Url: string }[] }>('/api/v1/user/question_recommendations', {
      Query: topic,
      Count: Math.min(count * 3, 20),
    });
    // 问题推荐会混进与旅行无关的讨论（政治、经济等），只保留和出行有关的问题
    const TRAVEL_Q = /旅游|旅行|攻略|自由行|景点|打卡|好玩|玩什么|去哪|怎么玩|吃什么|美食|餐厅|小吃|住|酒店|交通|巴士|口岸|签注|通行证|一个人|女生|安全|夜晚|晚上|带娃|老人|行程|路线|值得去|推荐/;
    return (data.Items ?? [])
      .filter((i) => TRAVEL_Q.test(i.Title))
      .slice(0, count)
      .map((i) => ({ title: i.Title, url: i.Url }));
  }
  const pool: [RegExp, string[]][] = [
    [/历史/, ['澳门有哪些被低估的历史建筑？', '世遗历史城区怎么走最顺？']],
    [/人少/, ['澳门有哪些游客很少的地方？', '路环值得专门去半天吗？']],
    [/美食/, ['澳门本地人常去的茶餐厅有哪些？', '葡国菜第一次吃点什么？']],
    [/女生|安全/, ['一个女生晚上在澳门哪里比较安全？', '女生独自去澳门住哪个区方便？']],
    [/拍照/, ['澳门哪些地方拍照出片又不挤？']],
  ];
  const qs = pool.filter(([re]) => re.test(topic)).flatMap(([, list]) => list);
  const list = (qs.length ? qs : ['第一次去澳门要注意什么？', '澳门两天一夜怎么安排？']).slice(0, count);
  return list.map((title) => ({ title, url: zhihuSearchUrl(title), demo: true }));
}

/** 问题下的回答摘要（与问题推荐共用 question_discovery 额度，点开时才调用） */
export async function questionAnswers(questionUrl: string, limit = 3): Promise<{ url: string; summary: string }[]> {
  if (ZHIHU_CONFIGURED && /zhihu\.com\/question\//.test(questionUrl)) {
    const data = await zget<{ Items: { Url: string; Summary: string }[] }>('/api/v1/content/question_answers', {
      QuestionUrl: questionUrl,
      Limit: limit,
    });
    return (data.Items ?? []).map((i) => ({ url: i.Url, summary: clip(i.Summary, 160) }));
  }
  return [{ url: questionUrl, summary: '示例模式：接入问题发现后，这里显示该问题下真实回答的摘要。' }];
}

// ───────────────────────── 6. 知乎用户数据（收藏）─────────────────────────
interface CollectionRaw {
  Title: string;
  Url: string;
  Summary: string;
  Favlists?: { Title: string }[];
}
const TRAVEL_RE = /澳门|澳門|macau|macao|氹仔|路环|路環|大三巴|湾区|港澳|旅行|旅游|攻略/i;
const MACAU_RE = /澳门|澳門|macau|macao|氹仔|路环|路環|大三巴|议事亭|官也街/i;

/**
 * 读取授权用户的收藏，筛出与澳门相关的内容。
 * oauthToken：用户通过知乎 OAuth 登录后的 access_token（经 X-OAuth-Token 传入）。
 * 没有 oauthToken 时，除非显式开启 owner 模式，否则不会读 Access Secret 所属账号的数据。
 */
export async function userFavorites(
  oauthToken?: string,
  opts: { owner?: boolean } = {},
): Promise<{ items: FavoriteItem[]; scanned: number; demo?: boolean }> {
  // owner 模式：不带 X-OAuth-Token，读取 Access Secret 所属账号（团队演示账号）的收藏，仅在显式开启时使用
  if (ZHIHU_CONFIGURED && (oauthToken || opts.owner)) {
    const recent = await zget<{ Items: CollectionRaw[] }>('/api/v1/user/collections', { Limit: 50 }, oauthToken);
    const all: CollectionRaw[] = [...(recent.Items ?? [])];
    // 再看名字像旅行的收藏夹（最多 3 个）
    const lists = await zget<{ Items: { UrlToken: number | string; Title: string }[] }>('/api/v1/user/favlists', { Limit: 50 }, oauthToken);
    for (const l of (lists.Items ?? []).filter((x) => TRAVEL_RE.test(x.Title)).slice(0, 3)) {
      const c = await zget<{ Items: CollectionRaw[] }>('/api/v1/user/favlist_contents', { FavlistUrlToken: String(l.UrlToken), Limit: 50 }, oauthToken);
      all.push(...(c.Items ?? []).map((i) => ({ ...i, Favlists: [{ Title: l.Title }] })));
    }
    const seen = new Set<string>();
    const items = all
      .filter((i) => MACAU_RE.test(`${i.Title} ${i.Summary}`))
      .filter((i) => (seen.has(i.Url) ? false : (seen.add(i.Url), true)))
      .map((i) => ({ title: i.Title, url: i.Url, excerpt: clip(i.Summary, 300), folder: i.Favlists?.[0]?.Title }));
    return { items, scanned: all.length };
  }
  const demo: FavoriteItem[] = [
    { title: '澳门三天两夜不踩雷攻略（示例收藏）', url: zhihuSearchUrl('澳门 三天两夜 攻略'), excerpt: '郑家大屋人少又好拍，亚婆井前地很安静，路环可以待半天，晚上去福隆新街吃饭。', folder: '旅行', demo: true },
    { title: '澳门世遗建筑一日步行路线（示例收藏）', url: zhihuSearchUrl('澳门 世遗 步行路线'), excerpt: '从妈阁庙出发，经岗顶前地到议事亭前地，最后到大三巴和大炮台。', folder: '旅行', demo: true },
    { title: '如何高效阅读论文（示例收藏，与澳门无关，会被过滤）', url: zhihuSearchUrl('高效阅读论文'), excerpt: '先读摘要和结论……', folder: '学习', demo: true },
  ];
  return { items: demo.filter((i) => MACAU_RE.test(`${i.title} ${i.excerpt}`)), scanned: demo.length, demo: true };
}

// ───────────────────────── 7. 知识库（RAG 检索）─────────────────────────
export async function kbSearch(query: string, limit = 3): Promise<KbChunk[]> {
  const kbId = process.env.ZHIHU_KB_ID;
  if (ZHIHU_CONFIGURED && kbId) {
    // 知识库检索 API：Items[].Content 是同一文档命中的有序片段，DocName 是文档名
    const data = await zpost<{ Items?: { Content: string[]; DocName: string; OriginUrl?: string }[] }>('/api/v1/knowledge/search', {
      Query: query,
      KnowledgeBaseIDs: [kbId],
      Limit: limit,
    });
    return (data.Items ?? []).map((i) => ({
      text: clip((i.Content ?? []).join(''), 400),
      title: i.DocName || '澳伴知识库',
      // 上传文件的 OriginUrl 是源文件下载地址，不适合给用户点；只保留知乎原文链接
      url: i.OriginUrl && /zhihu\.com/.test(i.OriginUrl) && !/assets\d*\.zhihu\.com/.test(i.OriginUrl) ? i.OriginUrl : undefined,
    }));
  }
  return localKnowledge(query);
}

/** 本地 JSON 兜底：未配置知识库或知识库调用失败时使用 */
export function localKnowledge(query: string): KbChunk[] {
  const k = knowledge;
  const chunks: KbChunk[] = [];
  const add = (title: string, text: string, url?: string) => chunks.push({ title, text, url, demo: !ZHIHU_CONFIGURED });
  if (/烟|smok/i.test(query)) add('禁烟规定', k.smoking.zh, k.smoking.url);
  if (/发财车|接驳|shuttle|口岸|码头/i.test(query)) add('免费接驳车', k.shuttle.zh);
  if (/台风|风球|下雨|天气|typhoon|rain/i.test(query)) add('台风信号', k.typhoon.zh, k.typhoon.url);
  if (/钱|支付|港币|pay|money/i.test(query)) add('货币与支付', k.money.zh);
  if (/安全|晚上|夜|女生|一个人|safe|night/i.test(query)) add('夜间安全', k.nightSafety.tips.map((t) => t.zh).join(''));
  if (/紧急|报警|电话|求助|emergency|police/i.test(query))
    add('紧急电话', k.emergency.items.map((i) => `${i.label.zh}：${i.number}`).join('；'));
  return chunks;
}

// ───────────────────────── 8. 小工具 · PDF 解析（异步任务）─────────────────────────
/**
 * 流程：上传文件拿 file_id → 创建解析任务拿 task_id → 轮询到 succeeded → 下载 result.url 的 JSON。
 * 额度：与 PPT 生成共用小工具日额度（普通用户每天 10 次，任务成功才计数）；上传另有每天 10 次限流。
 */
const authHeaders = () => ({ Authorization: `Bearer ${SECRET}`, 'X-Request-Timestamp': String(Math.floor(Date.now() / 1000)) });

export async function parsePdf(file: ArrayBuffer, filename = 'booking.pdf'): Promise<{ text: string; demo?: boolean }> {
  if (ZHIHU_CONFIGURED) {
    // 1. 上传
    const form = new FormData();
    form.set('file', new Blob([file], { type: 'application/pdf' }), filename);
    const up = await fetch(`${BASE}/resources/v1/files`, { method: 'POST', headers: authHeaders(), body: form, cache: 'no-store' });
    const upJson = (await up.json()) as Envelope<{ file_id: string }>;
    if (upJson.Code !== 0) throw new ZhihuError(upJson.Code, upJson.Message);
    const fileId = upJson.Data.file_id;

    // 2. 创建任务（同一个文件重复提交时返回同一个任务）
    const task = await fetch(`${BASE}/api/v1/pdf-parse/tasks`, {
      method: 'POST',
      headers: { ...authHeaders(), 'Content-Type': 'application/json', 'Idempotency-Key': `aoban-${fileId}` },
      body: JSON.stringify({ file_id: fileId }),
      cache: 'no-store',
    });
    const taskJson = (await task.json()) as Envelope<{ task_id: string }>;
    if (taskJson.Code !== 0) throw new ZhihuError(taskJson.Code, taskJson.Message);

    // 3. 轮询（最多约 60 秒）
    type TaskData = { task_status: string; result: { url: string } | null; error: { message: string } | null };
    for (let i = 0; i < 30; i++) {
      await new Promise((r) => setTimeout(r, 2000));
      const st = await zget<TaskData>(`/api/v1/pdf-parse/tasks/${encodeURIComponent(taskJson.Data.task_id)}`, {});
      if (st.task_status === 'failed') throw new ZhihuError(90001, st.error?.message ?? 'PDF 解析失败');
      if (st.task_status === 'succeeded' && st.result?.url) {
        // 4. 下载结果，按页拼出文本块
        const doc = (await (await fetch(st.result.url, { cache: 'no-store' })).json()) as {
          pages?: { blocks?: { type: string; content?: string }[] }[];
        };
        const text = (doc.pages ?? [])
          .flatMap((p) => p.blocks ?? [])
          .filter((b) => b.type !== 'figure' && b.content)
          .map((b) => b.content)
          .join('\n');
        return { text };
      }
    }
    throw new ZhihuError(90001, 'PDF 解析超时，请稍后再试');
  }
  // 示例模式：读取简单 PDF 里的明文（未压缩的文本流）；读不到就返回一张示例订单
  const raw = Buffer.from(file).toString('latin1');
  const texts = Array.from(raw.matchAll(/\(([^()]{2,200})\)\s*Tj/g)).map((m) => m[1]);
  if (texts.length > 2) return { text: texts.join('\n'), demo: true };
  return {
    text: '示例酒店订单\n酒店：澳门示例酒店（议事亭前地附近）\n入住：第 1 天 15:00\n退房：第 2 天 12:00',
    demo: true,
  };
}

// ───────────────────────── 9. 额度查询（缓存 5 分钟，不逐次查询）─────────────────────────
export type ApiId = 'global_search' | 'zhihu_search' | 'hot_list' | 'question_discovery' | 'zhida_openai' | 'tools' | 'knowledge' | 'user_data';

let quotaCache: { at: number; items: QuotaInfo[] } | null = null;
export async function quota(force = false): Promise<QuotaInfo[]> {
  if (!force && quotaCache && Date.now() - quotaCache.at < 300_000) return quotaCache.items;
  let items: QuotaInfo[];
  if (ZHIHU_CONFIGURED) {
    const data = await zget<{ APIID: string; APIName: string; TotalQuota: number; TotalUsed: number; RemainingQuota: number }[]>(
      '/api/v1/quota',
      {},
    );
    items = (data ?? []).map((q) => ({ capability: q.APIID, name: q.APIName, used: q.TotalUsed, limit: q.TotalQuota }));
  } else {
    items = [];
  }
  quotaCache = { at: Date.now(), items };
  return items;
}

/** 某项能力剩余不足 5% 时返回 true，调用方据此降级 */
export async function isLow(id: ApiId): Promise<boolean> {
  try {
    const q = (await quota()).find((x) => x.capability === id);
    return q ? q.limit > 0 && q.used >= q.limit * 0.95 : false;
  } catch {
    return false;
  }
}
