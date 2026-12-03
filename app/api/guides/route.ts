import { fail, json } from '@/lib/http';
import { findPlaces } from '@/lib/places';
import { seedsFrom } from '@/lib/seeds';
import { questionAnswers, zhihuSearch, type ZhihuSearchHit } from '@/lib/zhihu';

export const dynamic = 'force-dynamic';

const QUERIES = ['澳门 旅行攻略', '澳门 小众 人少 景点', '澳门 世遗 步行路线', '澳门 美食 攻略'];
let cache: { at: number; items: GuideHit[] } | null = null;

interface GuideHit extends ZhihuSearchHit {
  places: { zh: string; en: string }[];
}

/** GET：知乎攻略精选（多组关键词搜索，只保留提到具体地点的高赞内容，缓存 1 小时） */
export async function GET() {
  if (!cache || Date.now() - cache.at > 3600_000) {
    const results = await Promise.all(QUERIES.map((q) => zhihuSearch(q, 10).catch(() => [] as ZhihuSearchHit[])));
    const seen = new Set<string>();
    const items: GuideHit[] = results
      .flat()
      .filter((h) => (seen.has(h.url) ? false : (seen.add(h.url), true)))
      .map((h) => ({ ...h, places: findPlaces(`${h.title} ${h.excerpt}`).map((p) => p.name) }))
      .filter((h) => h.places.length > 0)
      .sort((a, b) => (b.votes ?? 0) - (a.votes ?? 0))
      .slice(0, 10);
    cache = { at: Date.now(), items };
  }
  return json({ items: cache.items });
}

/**
 * POST：把选中的攻略或用户粘贴的内容变成行程种子
 * { guides: [{title, text, url}] }  选中的精选攻略
 * { text }                          粘贴的攻略正文，或一个知乎问题链接
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as {
    guides?: { title: string; text: string; url?: string; demo?: boolean }[];
    text?: string;
  };

  if (Array.isArray(body.guides) && body.guides.length) {
    const seeds = seedsFrom(body.guides.slice(0, 10), 'experience', '知乎攻略');
    return json(seeds);
  }

  const text = (body.text ?? '').trim();
  if (!text) return fail('请粘贴攻略内容或知乎问题链接');
  if (text.length > 20000) return fail('内容太长了，请只粘贴攻略正文');

  const url = text.match(/https?:\/\/\S+/)?.[0];
  if (url && text.length < url.length + 20) {
    if (/zhihu\.com\/question\/\d+\/?(\?.*)?$/.test(url)) {
      // 问题链接：读取该问题下的回答摘要
      const answers = await questionAnswers(url, 20).catch(() => []);
      if (!answers.length) return fail('没有读到这个问题下的回答，请换一个问题或直接粘贴正文');
      const seeds = seedsFrom(
        answers.map((a, i) => ({ title: `问题下的第 ${i + 1} 个回答`, text: a.summary, url: a.url })),
        'experience',
        '知乎回答',
      );
      return seeds.seedIds.length ? json(seeds) : fail('回答里没有找到澳门的具体地点');
    }
    return fail('回答和文章的正文没法直接读取。请打开链接，把攻略正文复制粘贴进来；或者粘贴一个知乎「问题」链接。');
  }

  const seeds = seedsFrom([{ title: '你粘贴的攻略', text, url }], 'experience', '粘贴的攻略');
  return seeds.seedIds.length ? json(seeds) : fail('没有在内容里找到澳门的具体地点');
}
