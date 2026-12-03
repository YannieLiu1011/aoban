/**
 * 发财车（酒店免费穿梭巴士）：按出发时间判断某一程能不能坐，算候车 + 车程，
 * 末班已过时给出提醒。时刻表在 data/shuttles.json。
 */
import data from '@/data/shuttles.json';
import { km, PORTS } from './places';

type L = { zh: string; en: string };
type Pt = { lat: number; lng: number };
type Span = [string, string];
interface Route {
  a: string;
  b: string;
  ab: Span | null;
  ba: Span | null;
  freq: [number, number];
}

export const SHUTTLE_SOURCE = data.source;
const ROUTES = data.routes as Route[];
const NODES = data.nodes as Record<string, L & Pt>;

export const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
export const toHHMM = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(Math.round(m) % 60).padStart(2, '0')}`;

export function node(id: string): (L & Pt) | undefined {
  if (NODES[id]) return NODES[id];
  const p = PORTS.find((x) => x.id === id);
  return p ? { ...p.name, lat: p.lat, lng: p.lng } : undefined;
}

/** 一段发财车：从哪个上车点到哪个下车点、几点到几点有车 */
export interface ShuttleLeg {
  from: string;
  to: string;
  hours: Span;
  freq: [number, number];
  walkBefore: number;
  wait: number;
  ride: number;
  walkAfter: number;
  total: number;
}

const walkMin = (d: number) => (d < 0.08 ? 0 : Math.round((d / 4.5) * 60) + 2);
/** 上下车点离起终点不超过这么远才算顺路 */
const NEAR = 0.7;

function directed(): { from: string; to: string; hours: Span; freq: [number, number] }[] {
  const out: { from: string; to: string; hours: Span; freq: [number, number] }[] = [];
  for (const r of ROUTES) {
    if (r.ab) out.push({ from: r.a, to: r.b, hours: r.ab, freq: r.freq });
    if (r.ba) out.push({ from: r.b, to: r.a, hours: r.ba, freq: r.freq });
  }
  return out;
}
const DIRECTED = directed();

/**
 * 找 a → b 最省时的发财车。departAt：离开 a 的时间（分钟）。
 * 返回 ok = 有车可坐；closed = 顺路的车有，但这个时间不在服务时间内（附末班时间）。
 */
export function findShuttle(a: Pt, b: Pt, departAt: number): { ok?: ShuttleLeg; closed?: ShuttleLeg } {
  let ok: ShuttleLeg | undefined;
  let closed: ShuttleLeg | undefined;
  for (const r of DIRECTED) {
    const A = node(r.from);
    const B = node(r.to);
    if (!A || !B) continue;
    const dA = km(a, A);
    const dB = km(B, b);
    // 口岸上下车点：必须就在口岸（不让人从一个口岸走到另一个口岸去坐车）
    const isPort = (id: string) => PORTS.some((p) => p.id === id);
    if (dA > (isPort(r.from) ? 0.15 : NEAR) || dB > (isPort(r.to) ? 0.15 : NEAR)) continue;
    const walkBefore = walkMin(dA);
    const walkAfter = walkMin(dB);
    const wait = Math.round((r.freq[0] + r.freq[1]) / 4);
    const ride = Math.round((km(A, B) * 1.3 / 22) * 60) + 4;
    const total = walkBefore + wait + ride + walkAfter;
    const leg: ShuttleLeg = { from: r.from, to: r.to, hours: r.hours, freq: r.freq, walkBefore, wait, ride, walkAfter, total };
    const board = departAt + walkBefore;
    const first = toMin(r.hours[0]);
    // 头班车 15 分钟内就开：等一下也划算
    const early = board < first && first - board <= 15 ? first - board : 0;
    const running = (board >= first || early > 0) && board <= toMin(r.hours[1]);
    if (early) {
      leg.wait += early;
      leg.total += early;
    }
    if (running) {
      if (!ok || total < ok.total) ok = leg;
    } else if (!closed || toMin(r.hours[1]) > toMin(closed.hours[1])) closed = leg;
  }
  return { ok, closed: ok ? undefined : closed };
}

const freqText = (f: [number, number]) => (f[0] === f[1] ? `${f[0]}` : `${f[0]}–${f[1]}`);

export function shuttleText(s: ShuttleLeg): L {
  const A = node(s.from)!;
  const B = node(s.to)!;
  const walkZh = [s.walkBefore ? `先步行 ${s.walkBefore} 分钟到${A.zh}上车点，` : '', s.walkAfter ? `，下车后步行 ${s.walkAfter} 分钟` : ''];
  const walkEn = [s.walkBefore ? `walk ${s.walkBefore} min to the ${A.en} stop, then ` : '', s.walkAfter ? `, then walk ${s.walkAfter} min` : ''];
  return {
    zh: `🚌 ${walkZh[0]}免费发财车 ${A.zh}→${B.zh}，${freqText(s.freq)} 分钟一班，连候车约 ${s.wait + s.ride} 分钟${walkZh[1]}（服务 ${s.hours[0]}–${s.hours[1]}）`,
    en: `🚌 ${walkEn[0]}free shuttle ${A.en} → ${B.en}, every ${freqText(s.freq)} min, ~${s.wait + s.ride} min incl. waiting${walkEn[1]} (runs ${s.hours[0]}–${s.hours[1]})`,
  };
}

export function closedText(s: ShuttleLeg, departAt: number): L {
  const A = node(s.from)!;
  const B = node(s.to)!;
  const before = departAt < toMin(s.hours[0]);
  return before
    ? {
        zh: `${A.zh}→${B.zh}的发财车 ${s.hours[0]} 才开，这一程先打车`,
        en: `The ${A.en} → ${B.en} shuttle starts at ${s.hours[0]}; take a taxi for now`,
      }
    : {
        zh: `${A.zh}→${B.zh}的发财车末班约 ${s.hours[1]}，按计划已赶不上，这一程打车`,
        en: `The last ${A.en} → ${B.en} shuttle leaves around ${s.hours[1]}; you'll miss it, so take a taxi`,
      };
}

/** 某个口岸能直达的发财车（发现页「实用信息」用） */
export function routesAt(portId: string) {
  return DIRECTED.filter((r) => r.from === portId || r.to === portId).reduce<
    { hotel: string; name: L; inbound?: Span; outbound?: Span; freq: [number, number] }[]
  >((acc, r) => {
    const hotel = r.from === portId ? r.to : r.from;
    let row = acc.find((x) => x.hotel === hotel);
    if (!row) {
      row = { hotel, name: { zh: node(hotel)!.zh, en: node(hotel)!.en }, freq: r.freq };
      acc.push(row);
    }
    if (r.from === portId) row.inbound = r.hours;
    else row.outbound = r.hours;
    return acc;
  }, []);
}
