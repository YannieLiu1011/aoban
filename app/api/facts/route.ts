import knowledge from '@/data/knowledge.json';
import { json } from '@/lib/http';
import { webSearch, type WebSearchHit } from '@/lib/zhihu';

export const dynamic = 'force-dynamic';

/**
 * 澳门实用信息：用知乎「全网搜索」实时查官方来源（澳门特区政府 gov.mo 网站），
 * 查到就显示官方摘要、来源和时间；查不到时退回团队整理的资料（data/knowledge.json）。
 * 结果缓存 6 小时；台风信号缓存 30 分钟。
 */
const HOTEL_SITES = /(^|\.)(sands\.com\.mo|venetianmacao\.com|parisianmacao\.com|londonermacao\.com|sandsresortsmacao\.com|galaxymacau\.com|wynnresortsmacau\.com|wynnmacau\.com|mgm\.mo|studiocity-macau\.com|cityofdreamsmacau\.com|sjmresorts\.com|hotelisboa\.com|grandlisboapalace\.com)$/;
const GOV = /(^|\.)gov\.mo$/;

/** 每个主题用几种说法去搜，哪个先搜到官方网页就用哪个 */
const TOPICS = {
  smoking: { q: ['澳门 控烟 禁烟 罚款 规定', '澳门 卫生局 预防及控制吸烟制度', 'Macao smoking ban fine'], sites: [GOV], realtime: false, ttl: 6 * 3600_000 },
  shuttle: { q: ['澳门 酒店 免费穿梭巴士 时间表', '澳门 口岸 酒店 免费接驳车', 'Macau free shuttle bus schedule'], sites: [GOV, HOTEL_SITES], realtime: false, ttl: 6 * 3600_000 },
  typhoon: { q: ['澳门 热带气旋信号 地球物理气象局', '澳门 风球 信号 今日', 'SMG tropical cyclone signal Macao'], sites: [GOV], realtime: true, ttl: 30 * 60_000 },
  money: { q: ['澳门 金融管理局 澳门元 港元 挂钩', '澳门 旅客 澳门元 港币 移动支付', '澳门通 支付宝 充值'], sites: [GOV], realtime: false, ttl: 6 * 3600_000 },
  emergency: { q: ['澳门 紧急求助电话 999 治安警察局', '澳门 报警 电话 112 110'], sites: [GOV], realtime: false, ttl: 6 * 3600_000 },
} as const;
type Topic = keyof typeof TOPICS;

export interface OfficialFact {
  title: string;
  summary: string;
  url: string;
  site: string;
  publishedAt?: string;
  fetchedAt: string;
  /** 来自酒店官网（不是政府网站） */
  hotel?: boolean;
}

const cache = new Map<Topic, { at: number; fact: OfficialFact | null }>();

async function lookup(topic: Topic): Promise<OfficialFact | null> {
  const cfg = TOPICS[topic];
  const hit = cache.get(topic);
  if (hit && Date.now() - hit.at < cfg.ttl) return hit.fact;
  let fact: OfficialFact | null = null;
  for (const q of cfg.q) {
    try {
      const hits = await webSearch(q, 10, cfg.realtime ? { realtime: true, sinceDays: 3 } : {});
      // 按网站优先级找：先政府网站，再酒店官网
      for (const re of cfg.sites) {
        const h = hits.find((x) => !x.demo && x.site && re.test(x.site));
        if (h) {
          fact = { title: h.title, summary: h.summary, url: h.url, site: h.site!, publishedAt: h.publishedAt, fetchedAt: new Date().toISOString(), hotel: re === HOTEL_SITES || undefined };
          break;
        }
      }
    } catch {
      /* 换下一种说法再试 */
    }
    if (fact) break;
  }
  cache.set(topic, { at: Date.now(), fact });
  return fact;
}

type Fallback = { zh: string; en: string; url?: string; verified: boolean; checkedAt?: string; sources?: { title: string; url: string }[] };

export async function GET() {
  const topics = Object.keys(TOPICS) as Topic[];
  const facts = await Promise.all(topics.map(lookup));
  const fallback: Record<Topic, Fallback> = {
    smoking: knowledge.smoking,
    shuttle: knowledge.shuttle,
    typhoon: knowledge.typhoon,
    money: knowledge.money,
    emergency: {
      zh: knowledge.emergency.items.map((i) => `${i.label.zh}：${i.number}`).join('；'),
      en: knowledge.emergency.items.map((i) => `${i.label.en}: ${i.number}`).join('; '),
      verified: knowledge.emergency.verified,
      checkedAt: knowledge.emergency.checkedAt,
    },
  };
  return json(Object.fromEntries(topics.map((t, i) => [t, { official: facts[i], fallback: fallback[t] }])));
}
