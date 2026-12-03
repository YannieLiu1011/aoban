import { fail, json } from '@/lib/http';
import { llm } from '@/lib/llm';
import type { SuggestedQuestion } from '@/lib/types';
import { withTimeout } from '@/lib/routeSeeds';
import { discoverQuestions, ZHIHU_CONFIGURED, zhida, zhihuSearch, type ZhihuSearchHit } from '@/lib/zhihu';

/** 热门老问题：用知乎搜索找已有很多回答、浏览量大的问题（回答链接 → 问题链接） */
async function hotQuestions(topics: string[]): Promise<(SuggestedQuestion & { topic: string })[]> {
  const lists = await Promise.all(
    topics.slice(0, 3).map((t) => withTimeout(zhihuSearch(`${t} 攻略`, 10).catch(() => [] as ZhihuSearchHit[]), 6_000, [] as ZhihuSearchHit[])),
  );
  const byQ = new Map<string, SuggestedQuestion & { topic: string }>();
  lists.forEach((hits, i) =>
    hits.forEach((h) => {
      const m = h.url.match(/^(https?:\/\/www\.zhihu\.com\/question\/\d+)/);
      if (!m || !/澳门|澳門/.test(h.title)) return;
      const prev = byQ.get(m[1]);
      if (!prev || (h.votes ?? 0) > (prev.heat ?? 0)) byQ.set(m[1], { title: h.title, url: m[1], kind: 'hot', heat: h.votes, demo: h.demo, topic: topics[i] });
    }),
  );
  return [...byQ.values()].sort((a, b) => (b.heat ?? 0) - (a.heat ?? 0)).slice(0, 4);
}

export const dynamic = 'force-dynamic';

/**
 * 写知乎回答：
 *  GET  ?topics=第一次去澳门|澳门一日游  → 用「问题发现」找正在等人回答的相关问题，再用知乎搜索补上热门老问题
 *  POST { draft, question }               → 用知乎直答把草稿润色得更自然（只改措辞，不加事实）
 */
export async function GET(req: Request) {
  const topics = (new URL(req.url).searchParams.get('topics') ?? '')
    .split('|')
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 5);
  if (!topics.length) return fail('缺少关键词');
  const [lists, hot] = await Promise.all([
    Promise.all(topics.map((t) => withTimeout(discoverQuestions(t, 3).catch(() => [] as SuggestedQuestion[]), 6_000, [] as SuggestedQuestion[]))),
    ZHIHU_CONFIGURED ? hotQuestions(topics) : Promise.resolve([]),
  ]);
  const seen = new Set<string>();
  const out: (SuggestedQuestion & { topic: string })[] = [];
  lists.forEach((list, i) =>
    list.forEach((q) => {
      if (seen.has(q.title)) return;
      seen.add(q.title);
      out.push({ ...q, kind: 'waiting', topic: topics[i] });
    }),
  );
  // 提到澳门的问题排前面
  out.sort((a, b) => Number(/澳门|澳門/.test(b.title)) - Number(/澳门|澳門/.test(a.title)));
  // 等人回答的问题（更容易被看到）+ 热门老问题（浏览量大）
  const hotOnly = hot.filter((q) => !seen.has(q.title));
  return json({ questions: [...out.slice(0, 5), ...hotOnly] });
}

const times = (s: string) => s.match(/\d{1,2}:\d{2}/g) ?? [];

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { draft?: string; question?: string } | null;
  const draft = (body?.draft ?? '').trim().slice(0, 6000);
  if (!draft) return fail('缺少草稿');
  const prompt = `下面是一位用户澳门旅行后写的知乎回答草稿${body?.question ? `，要回答的问题是「${body.question}」` : ''}。请把它润色成自然、口语化、像真人写的知乎回答：
1. 保留所有事实、时间、数字和地点名，不要删掉任何一条「新鲜信息」；
2. 不要添加草稿里没有的店名、价格、评价或数据；
3. 保留【路线】【每一站】这类小标题和分段，不要用 Markdown 的 ** 或 #；
4. 保留「【这里放一张…的照片】」这样的占位行；
5. 直接输出回答正文，不要任何说明。

草稿：
${draft}`;
  let out = '';
  let engine = '';
  if (ZHIHU_CONFIGURED) {
    try {
      out = (await zhida(prompt)).answer;
      engine = 'zhida';
    } catch {
      /* 直答出错就用备用模型 */
    }
  }
  if (!out) {
    const r = await llm([{ role: 'user', content: prompt }], { maxTokens: 2000 });
    if (r) {
      out = r;
      engine = 'llm';
    }
  }
  if (!out) return json({ text: draft, engine: 'none', unchanged: true, reason: 'demo' });
  out = out.replace(/\*\*/g, '').replace(/^#+\s*/gm, '').trim();
  // 安全检查：草稿里的时间点大部分都要还在，否则说明改动太大，退回原稿
  const want = [...new Set(times(draft))];
  const kept = want.filter((t) => out.includes(t)).length;
  if (want.length && kept / want.length < 0.8) return json({ text: draft, engine, unchanged: true, reason: 'changed-facts' });
  return json({ text: out, engine });
}
