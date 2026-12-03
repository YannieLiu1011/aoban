import { json } from '@/lib/http';
import { findPlaces } from '@/lib/places';
import type { DiscoverItem } from '@/lib/types';
import { discoverQuestions, hotList, webSearch, zhihuSearch } from '@/lib/zhihu';

export const dynamic = 'force-dynamic';

const RELEVANT = /澳门|澳門|macau|macao|湾区|灣區|港澳|珠海|香港|横琴|旅行|旅游|出游|假期|景点|攻略/i;
let eventCache: { at: number; items: DiscoverItem[] } | null = null;
const now = () => new Date().toISOString();

export async function GET() {
  const [hot, events] = await Promise.all([hotTopics().catch(() => []), recentEvents().catch(() => [])]);
  return json({ hot, events });
}

const hint = (text: string) => {
  const p = findPlaces(text)[0];
  return p ? { id: p.id, name: p.name, lat: p.lat, lng: p.lng } : undefined;
};

/**
 * 「大家正在聊」：依次尝试，哪一步有结果就用哪一步，任何一步出错都不影响下一步：
 * ① 知乎热榜里与澳门、湾区、旅行相关的话题 → ② 知乎搜索「澳门 旅行」的讨论 → ③ 问题发现推荐的澳门旅行问题 → ④ 内置的常见问题
 */
async function hotTopics(): Promise<DiscoverItem[]> {
  try {
    const items = (await hotList()).filter((h) => RELEVANT.test(`${h.title} ${h.excerpt}`));
    if (items.length)
      return items.slice(0, 6).map((h, i) => ({
        id: `hot-${i}`,
        kind: 'hot',
        title: h.title,
        summary: h.excerpt,
        url: h.url,
        image: h.thumbnail,
        placeHint: hint(`${h.title} ${h.excerpt}`),
        source: { kind: 'experience', title: '知乎热榜', url: 'https://www.zhihu.com/hot', fetchedAt: now(), demo: h.demo },
      }));
  } catch (e) {
    console.warn('[discover] 知乎热榜失败', e);
  }
  try {
    const hits = await zhihuSearch('澳门 旅行 推荐', 6);
    if (hits.length)
      return hits.map((h, i) => ({
        id: `talk-${i}`,
        kind: 'hot',
        title: h.title,
        summary: h.excerpt,
        url: h.url,
        placeHint: hint(`${h.title} ${h.excerpt}`),
        source: { kind: 'experience', title: '知乎搜索', fetchedAt: now(), demo: h.demo },
      }));
  } catch (e) {
    console.warn('[discover] 知乎搜索失败', e);
  }
  try {
    const qs = await discoverQuestions('澳门旅游', 6);
    if (qs.length)
      return qs.map((q, i) => ({
        id: `q-${i}`,
        kind: 'hot',
        title: q.title,
        summary: '',
        url: q.url,
        placeHint: hint(q.title),
        source: { kind: 'experience', title: '知乎问题发现', fetchedAt: now(), demo: q.demo },
      }));
  } catch (e) {
    console.warn('[discover] 问题发现失败', e);
  }
  return FALLBACK_QUESTIONS.map((title, i) => ({
    id: `fb-${i}`,
    kind: 'hot',
    title,
    summary: '',
    url: `https://www.zhihu.com/search?type=content&q=${encodeURIComponent(title)}`,
    placeHint: hint(title),
    source: { kind: 'knowledge', title: '常见问题（知乎接口暂时没有返回）', fetchedAt: now() },
  }));
}

const FALLBACK_QUESTIONS = [
  '第一次去澳门，一天怎么玩最顺？',
  '澳门有哪些本地人常去、游客少的地方？',
  '澳门的葡挞、猪扒包去哪家吃？',
  '从横琴口岸进澳门，怎么坐发财车？',
  '女生一个人晚上在澳门安全吗？',
];

/** 全网搜索近 45 天的澳门展览、活动、演出（缓存 1 小时） */
async function recentEvents(): Promise<DiscoverItem[]> {
  if (eventCache && Date.now() - eventCache.at < 3600_000) return eventCache.items;
  const hits = await webSearch('澳门 近期 展览 活动 演出', 8, { realtime: true, sinceDays: 45 });
  const items: DiscoverItem[] = hits.map((h, i) => {
    const place = findPlaces(`${h.title} ${h.summary}`)[0];
    return {
      id: `event-${i}`,
      kind: 'event',
      title: h.title,
      summary: h.summary,
      url: h.url,
      when: h.publishedAt,
      placeHint: place ? { id: place.id, name: place.name, lat: place.lat, lng: place.lng } : undefined,
      source: { kind: 'official', title: h.site ?? '全网搜索', url: h.url, fetchedAt: now(), demo: h.demo },
    };
  });
  eventCache = { at: Date.now(), items };
  return items;
}
