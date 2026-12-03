/**
 * 行程生成与修改（确定性规则，不依赖大模型，保证演示稳定）。
 * 知乎搜索的经验内容在 enrich.ts 里补到每张卡片上。
 */
import { findPlaces, PLACES, placeById, km, portById, type Port } from './places';
import { attachReminders, isNight, safetyOn } from './reminders';
import { closedText, findShuttle, shuttleText } from './shuttle';
import { filterIdol, IDOL_ROUTES, IDOL_SOURCE_TITLE, idolRouteById, type IdolRoute } from './idol';
import { MAP_STOPS, CURATED_SETS, CURATED_SOURCE, OLDYOUNG_TWO_DAYS, type CuratedPoint, type CuratedRoute, type CuratedSetId } from './curated';
import type { AnswerCard, CardPoint, Budget, Island, Place, Plan, PlanDay, PlanStop, Preferences, PrefTag, Source } from './types';

const uid = () => Math.random().toString(36).slice(2, 10);
type L = { zh: string; en: string };
type Transport = NonNullable<PlanStop['transport']>;

/** 一天的片区主题；groups = 一天里要去的几个区域（天数少于选中的区域时会合并到同一天） */
type Theme = { areas: Place['area'][]; title: L; groups?: Place['area'][][] };

const THEMES: Theme[] = [
  { areas: ['peninsula-south', 'peninsula-center'], title: { zh: '半岛世遗慢走', en: 'Historic peninsula' } },
  { areas: ['coloane', 'taipa', 'cotai'], title: { zh: '路环与氹仔', en: 'Coloane & Taipa' } },
  { areas: ['peninsula-east', 'peninsula-center'], title: { zh: '东望洋与海边', en: 'Guia Hill & waterfront' } },
];

const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const toHHMM = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

const libSource = (): Source => ({ kind: 'knowledge', title: '澳伴地点库（团队整理）', fetchedAt: new Date().toISOString() });

export type PopMap = Record<string, { score: number; count: number }>;

const popSource = (p: Place, count: number): Source => ({
  kind: 'experience',
  title: `知乎热度：${count} 篇相关内容提到${p.name.zh}`,
  url: `https://www.zhihu.com/search?type=content&q=${encodeURIComponent(`澳门 ${p.name.zh}`)}`,
  fetchedAt: new Date().toISOString(),
});

export function stopFromPlace(p: Place, extra: Source[] = [], pop?: PopMap): PlanStop {
  const tips: L[] = [p.blurb];
  if (p.quietTip) tips.push(p.quietTip);
  if (p.ticket === 0) tips.push({ zh: '免费参观', en: 'Free entry' });
  const hot = pop?.[p.id]?.count;
  if (hot) extra = [popSource(p, hot), ...extra];
  return {
    id: uid(),
    placeId: p.id,
    name: p.name,
    start: '09:30',
    minutes: p.minutes,
    lat: p.lat,
    lng: p.lng,
    tips,
    sources: [libSource(), ...extra],
    reminders: [],
    hot: hot || undefined,
    area: p.area,
    resort: p.kind === 'casino-resort' || undefined,
  };
}

const MEAL_TIP: Record<Budget, L> = {
  low: { zh: '省钱吃法：附近的茶餐厅、粥面店，或街市熟食中心，人均几十澳门元。', en: 'On a budget: a nearby cha chaan teng, noodle shop or market food centre.' },
  mid: { zh: '可以吃一顿葡国菜或老字号，人多、评价多的店优先。', en: 'Try Macanese/Portuguese food or an old-name shop; busy, well-reviewed places first.' },
  high: { zh: '可以订附近酒店里的高级餐厅，热门餐厅建议提前订位。', en: 'Consider a fine-dining restaurant in a nearby hotel; book popular ones ahead.' },
};

function mealStop(kind: 'lunch' | 'dinner', near?: Place, budget?: Budget): PlanStop {
  const area = near ? near.name : undefined;
  return {
    id: uid(),
    name:
      kind === 'lunch'
        ? { zh: `午餐${area ? ` · ${area.zh}附近` : ''}`, en: `Lunch${area ? ` near ${area.en}` : ''}` }
        : { zh: `晚餐${area ? ` · ${area.zh}附近` : ' · 主街餐厅'}`, en: `Dinner${area ? ` near ${area.en}` : ' on a main street'}` },
    start: kind === 'lunch' ? '12:00' : '18:30',
    minutes: kind === 'lunch' ? 60 : 75,
    lat: near?.lat,
    lng: near?.lng,
    tips: [budget ? MEAL_TIP[budget] : { zh: '附近自由选择，优先人多、评价多的店。', en: 'Pick freely nearby; busy, well-reviewed places first.' }],
    sources: [],
    reminders: [],
    meal: kind,
    area: near?.area,
  };
}

// ───────────────────────── 交通与预算建议 ─────────────────────────
/** 不同预算默认的步行上限（公里）：省钱多走路，预算高就早点打车 */
const WALK_LIMIT: Record<Budget, number> = { low: 1.6, mid: 1.3, high: 0.8 };

/** 一站在哪个片区：自带的 → 地点库 → 离它最近的地点 */
function areaOf(s: PlanStop): Place['area'] | undefined {
  if (s.area) return s.area;
  if (s.placeId) return placeById(s.placeId)?.area;
  if (s.lat === undefined || s.lng === undefined) return undefined;
  const me = { lat: s.lat, lng: s.lng };
  return [...PLACES].sort((a, b) => km(a, me) - km(b, me))[0]?.area;
}

const islandOfArea = (a?: Place['area']): Island | undefined =>
  !a ? undefined : a.startsWith('peninsula') ? 'peninsula' : a === 'coloane' ? 'coloane' : 'taipa';

/** 的士车费估算：起步 21 澳门元（首 1.6 公里），之后每 220 米 2 元；路程按直线距离 × 1.35 估 */
export function taxiFare(d: number, from?: PlanStop, toArea?: Place['area']): number {
  const road = d * 1.35;
  let fare = 21 + Math.max(0, Math.ceil((road - 1.6) / 0.22)) * 2;
  const fromIsland = from ? islandOfArea(areaOf(from)) : undefined;
  if (toArea === 'coloane' && fromIsland === 'peninsula') fare += 5;
  if (toArea === 'coloane' && fromIsland === 'taipa') fare += 2;
  if (from?.port && /港珠澳|氹仔码头/.test(from.name.zh)) fare += 5;
  return Math.round(fare / 5) * 5;
}

/** 从这一站出发，去哪里打车最方便 */
function pickup(a: PlanStop): L {
  if (a.port) {
    const extra = /港珠澳|氹仔码头/.test(a.name.zh) ? '（这里的士站上车加收 5 澳门元）' : '';
    return { zh: `在口岸的士站排队上车${extra}`, en: 'Queue at the port taxi stand' };
  }
  if (a.resort) return { zh: '在酒店大堂门口的士站排队上车，也可以请门童帮忙叫车', en: 'Take a taxi from the hotel lobby taxi stand' };
  switch (areaOf(a)) {
    case 'peninsula-center':
      return { zh: '老城区巷子窄、多是步行街，先走到新马路或南湾大马路路边截车，或去新葡京门口的士站', en: 'Walk out to Avenida de Almeida Ribeiro or Av. da Praia Grande, or the Grand Lisboa taxi stand' };
    case 'peninsula-south':
      return { zh: '走到西湾湖或妈阁一带的大马路边截车，也可以用高德叫车', en: 'Hail one on the main road by Sai Van Lake / A-Ma, or call one on Amap' };
    case 'peninsula-east':
      return { zh: '走到附近大马路边截车，渔人码头一带也可以去酒店门口的士站', en: 'Hail one on the main road, or use a hotel taxi stand near Fisherman’s Wharf' };
    case 'taipa':
      return { zh: '官也街一带是步行区，走到外面的地堡街或告利雅施利华街路边截车，或步行约 10 分钟去澳门银河的士站', en: 'Taipa Village is pedestrian — walk out to Rua de Bragança, or ~10 min to the Galaxy taxi stand' };
    case 'cotai':
      return { zh: '就近去酒店大堂门口的士站排队上车', en: 'Use the nearest hotel lobby taxi stand' };
    case 'coloane':
      return { zh: '路环的士少，建议用高德或 Uber 提前叫车；叫不到就到路环市区巴士站坐巴士', en: 'Few taxis in Coloane — call one on Amap/Uber, or take a bus from Coloane Village' };
    default:
      return { zh: '走到附近大马路边截车，或用高德叫车', en: 'Hail one on the nearest main road, or call one on Amap' };
  }
}

/** 下午 4–5 点是的士交班时间 */
const shiftChange = (departAt: number) => departAt >= 16 * 60 && departAt < 17 * 60;

/** 两站之间的交通方式和耗时；超过步行距离时先看有没有顺路、正在运行的发财车，再按预算给建议 */
function leg(a: PlanStop | undefined, b: PlanStop, walkLimit?: number, departAt = 0, budget?: Budget): { text: Transport; minutes: number } | undefined {
  if (!a || a.lat === undefined || b.lat === undefined || a.lng === undefined || b.lng === undefined) return undefined;
  const A = { lat: a.lat, lng: a.lng };
  const B = { lat: b.lat, lng: b.lng };
  const d = km(A, B);
  if (d < 0.05) return undefined;
  const limit = walkLimit ?? (budget ? WALK_LIMIT[budget] : 1.3);
  if (d < limit) {
    const m = Math.round((d / 4.5) * 60) + 3;
    return { text: { zh: `步行约 ${m} 分钟`, en: `About ${m} min on foot`, mode: 'walk' }, minutes: m };
  }
  const taxi = Math.round((d / 25) * 60) + (d < 4 ? 8 : 12);
  const fare = taxiFare(d, a, areaOf(b));
  const where = pickup(a);
  const bus = findShuttle(A, B, departAt);
  const shift: L | undefined = shiftChange(departAt)
    ? { zh: '下午 4–5 点是的士交班时间，比较难打车，可以提前叫车或改坐巴士。', en: 'Taxis change shifts around 4–5 pm and are hard to get; book ahead or take a bus.' }
    : undefined;

  // 省钱：发财车 > 巴士 / 轻轨；预算高：直接打车
  if (budget !== 'high' && bus.ok && bus.ok.total <= taxi + (budget === 'low' ? 35 : 20)) {
    return {
      text: {
        ...shuttleText(bus.ok),
        mode: 'shuttle',
        advice: budget === 'low' ? { zh: '发财车免费，最省钱。', en: 'Casino shuttles are free.' } : undefined,
      },
      minutes: bus.ok.total,
    };
  }
  const sameIsland = islandOfArea(areaOf(a)) === islandOfArea(areaOf(b));
  if (budget === 'low') {
    const m = Math.round(taxi * 1.8) + 5;
    const lrt = islandOfArea(areaOf(a)) === 'taipa' && islandOfArea(areaOf(b)) === 'taipa' && d > 1.5;
    return {
      text: {
        zh: `坐巴士约 ${m} 分钟`,
        en: `About ${m} min by bus`,
        mode: 'bus',
        warn: bus.closed ? closedText(bus.closed, departAt) : undefined,
        advice: {
          zh: `巴士每程 6 澳门元，登记过的澳门通 3 元${lrt ? '；氹仔、路氹之间也可以坐轻轨' : ''}。用高德或「澳门出行」查具体线路；赶时间的话打车约 ${fare} 澳门元。`,
          en: `Bus fare MOP 6 (MOP 3 with a registered Macau Pass)${lrt ? '; the LRT also links Taipa and Cotai' : ''}. A taxi would be about MOP ${fare}.`,
        },
      },
      minutes: m,
    };
  }
  return {
    text: {
      zh: `打车约 ${taxi} 分钟`,
      en: `About ${taxi} min by taxi`,
      mode: 'taxi',
      warn: bus.closed && budget !== 'high' ? closedText(bus.closed, departAt) : shift,
      advice: {
        zh: `上车：${where.zh}。车费约 ${fare} 澳门元（按里程估算，以计价器为准）。`,
        en: `${where.en}; about MOP ${fare} (estimate, metered).`,
      },
    },
    minutes: taxi,
  };
}

/** 每天顶部的出行建议（按预算） */
function dayAdvice(budget: Budget | undefined, stops: PlanStop[]): L[] {
  if (!budget) return [];
  const out: L[] = [];
  if (budget === 'low') {
    out.push({ zh: '预算 0–1000：以步行、免费发财车和巴士、轻轨为主。巴士每程 6 澳门元，登记过的澳门通 3 元；路氹各大酒店和口岸之间多有免费发财车。', en: 'Budget under 1,000: walk, and use free casino shuttles, buses and the LRT. Bus fare MOP 6 (MOP 3 with a registered Macau Pass).' });
    out.push({ zh: '正餐选茶餐厅、粥面店，或用猪扒包、蛋挞等小吃代替一顿，花费更可控；景点优先免费的，收费项目按兴趣选做。', en: 'Eat at cha chaan tengs and noodle shops; favour free sights.' });
  } else if (budget === 'mid') {
    out.push({ zh: '预算 1000–3000：1.3 公里内走路，跨区（半岛 ↔ 氹仔 ↔ 路环）或累了就打车。的士起步 21 澳门元（首 1.6 公里），之后每 220 米 2 元，每段路下面有估价和上车地点。', en: 'Budget 1,000–3,000: walk short hops, taxi between districts. Taxi flag fall MOP 21 (first 1.6 km), then MOP 2 per 220 m.' });
    out.push({ zh: '路氹酒店之间、口岸到酒店先看有没有发财车，免费又直达；正餐可以安排一顿葡国菜或老字号。', en: 'Check free shuttles between Cotai resorts; treat yourself to one Macanese meal.' });
  } else {
    out.push({ zh: '预算 3000 以上：稍远就打车，省时省力。可以用高德或 Uber（2026 年起以 Uber Taxi 形式在澳门运营，叫的是持牌的士，以 App 内显示为准）提前叫车。', en: 'Budget 3,000+: take taxis freely; call one on Amap or Uber (Uber Taxi, licensed cabs, since 2026).' });
    out.push({ zh: '威尼斯人、巴黎人、伦敦人之间有室内通道相连，下雨也不用出门；正餐可以订酒店里的高级餐厅，热门的提前订位。', en: 'The Venetian, Parisian and Londoner are linked indoors; book fine dining ahead.' });
  }
  const hasColoane = stops.some((s) => areaOf(s) === 'coloane');
  const hasSurchargePort = stops.some((s) => s.port && /港珠澳|氹仔码头/.test(s.name.zh));
  if (budget !== 'low' && (hasColoane || hasSurchargePort)) {
    out.push({ zh: '的士附加费：去路环从氹仔加 2 澳门元、从半岛加 5 元；在机场、氹仔码头、港珠澳大桥口岸的士站上车加 5 元。', en: 'Taxi surcharges: to Coloane +MOP 2 from Taipa, +5 from the peninsula; +5 from airport / Taipa ferry / HZMB stands.' });
  }
  return out;
}

/** 按顺序重新计算每站的开始时间和交通；出发时间、「我到了」的实际时间、停留时长都可以由用户调整 */
export function retimeDay(day: PlanDay): PlanDay {
  let cursor = toMin(day.startAt ?? '09:30');
  const anchored = day.anchor && day.stops.some((s) => s.id === day.anchor!.stopId) ? day.anchor : undefined;
  const stops = day.stops.map((s, i) => {
    const l = leg(day.stops[i - 1], s, day.walkLimitKm, cursor, day.budget);
    if (l) cursor += l.minutes;
    let start = cursor;
    if (s.fixed) start = toMin(s.start);
    else if (anchored && s.id === anchored.stopId) {
      start = toMin(anchored.at);
    } else if (s.placeId === LATE_ID) start = Math.max(cursor, LATE_AT);
    else if (s.meal === 'dinner') start = Math.max(cursor, toMin('18:30'));
    else if (s.meal === 'lunch') start = Math.max(cursor, toMin('11:45'));
    cursor = start + s.minutes;
    return { ...s, start: toHHMM(start), transport: l?.text };
  });
  return { ...day, stops };
}

/** 按当天实际去的片区起标题 */
function titleFor(picks: Place[], fallback: L): L {
  const count = (areas: Place['area'][]) => picks.filter((p) => areas.includes(p.area)).length;
  const best = THEMES.map((t) => ({ t, c: count(t.areas.slice(0, 1)) })).sort((a, b) => b.c - a.c)[0];
  if (count(['peninsula-south', 'peninsula-center']) >= picks.length * 0.6) return THEMES[0].title;
  return best && best.c > 0 ? best.t.title : fallback;
}

/** 调整偏好里的分级标签 → 地点库里用的标签 */
function placeTags(tags: PrefTag[]): Set<PrefTag> {
  const out = new Set<PrefTag>(tags);
  if (tags.includes('kids') || tags.includes('elder') || tags.includes('family')) out.add('family');
  if (tags.includes('idol') || tags.includes('couple')) out.add('photo');
  if (tags.includes('elder')) out.add('relaxed');
  if (tags.includes('budget')) out.add('quiet');
  return out;
}

/** 带老人、带小孩或想轻松：少排几站、少爬坡、早点打车 */
export const isGentle = (prefs: Preferences) => ['elder', 'kids', 'relaxed'].some((t) => prefs.tags.includes(t as PrefTag));

/**
 * 必去：不管选什么标签都优先安排（在所选区域内）。一天玩不了几站时（带老人、带小孩）也先排这些。
 * 威尼斯人、巴黎人、伦敦人之间有室内通道，算作一站；永利皇宫缆车排在下午 4 点以后。
 */
export const MUST = new Set(['ruins-st-paul', 'venetian', 'parisian-eiffel', 'londoner', 'wynn-palace']);
const COTAI_TRIO = new Set(['venetian', 'parisian-eiffel', 'londoner']);
const LATE_ID = 'wynn-palace';
const LATE_AT = 16 * 60;
/** 按「站」计数：三家相连的度假村只算一站 */
const stopCount = (ps: Place[]) => ps.filter((p) => !COTAI_TRIO.has(p.id)).length + (ps.some((p) => COTAI_TRIO.has(p.id)) ? 1 : 0);

/** 出游对象额外加分的地点 */
const TRIP_BOOST: Partial<Record<PrefTag, string[]>> = {
  couple: ['parisian-eiffel', 'wynn-palace', 'travessa-amor', 'penha-hill', 'macau-tower', 'taipa-houses', 'fishermans-wharf'],
  kids: ['giant-panda', 'macau-tower', 'fishermans-wharf', 'venetian', 'parisian-eiffel', 'hac-sa-beach'],
  elder: ['venetian', 'londoner', 'taipa-houses', 'coloane-village', 'art-museum'],
  friends: ['grand-lisboa', 'cunha-street', 'parisian-eiffel', 'macau-tower', 'felicidade-street'],
  solo: ['lou-kau-mansion', 'st-joseph-seminary', 'lilau-square', 'coloane-village'],
};

/**
 * 地点打分：偏好标签 + 出游对象 + 预算 + 知乎热度 + 收藏 / 攻略 / 知乎路线里提到的地点。
 * 「第一次来澳门」热度权重最高；「人少」时越热门越往后放（热门通常也拥挤）。
 */
function score(p: Place, prefs: Preferences, seeds: Set<string>, pop: PopMap = {}): number {
  let s = p.kind === 'sight' || p.kind === 'museum' ? 1 : 0.5;
  for (const t of placeTags(prefs.tags)) if (p.tags.includes(t)) s += 2;
  for (const t of prefs.tags) if (TRIP_BOOST[t]?.includes(p.id)) s += 2.5;
  if (seeds.has(p.id)) s += 6;
  if (MUST.has(p.id)) s += 12;
  const heat = pop[p.id]?.score ?? 0;
  const quiet = prefs.tags.includes('quiet');
  const first = prefs.tags.includes('first');
  s += heat * (first ? 5 : 2.5) - (quiet ? heat * 2 : 0);
  // 预算：省钱优先免费景点；预算高可以多去度假村
  if (prefs.budget === 'low') s += p.ticket === 0 ? 1.5 : p.ticket === null && p.kind !== 'food' ? -1.5 : 0;
  if (prefs.budget === 'high' && p.kind === 'casino-resort') s += 1;
  // 带老人或想少走路：避开要爬坡的地方
  if (isGentle(prefs) && STEEP.has(p.id)) s -= 4;
  return s;
}

const STEEP = new Set(['penha-hill', 'guia-lighthouse', 'lilau-square']);

function portStop(port: Port, kind: 'start' | 'end'): PlanStop {
  return {
    id: uid(),
    name: kind === 'start' ? { zh: `从${port.name.zh}出发`, en: `Start at ${port.name.en}` } : { zh: `回到${port.name.zh}`, en: `Back to ${port.name.en}` },
    start: '09:30',
    minutes: kind === 'start' ? 20 : 15,
    lat: port.lat,
    lng: port.lng,
    tips: [port.tip],
    sources: [],
    reminders: [],
    port: true,
  };
}

/** 只选了部分区域时用的片区主题 */
const ISLAND_THEMES: Record<Island, Theme[]> = {
  peninsula: [THEMES[0], THEMES[2]],
  taipa: [{ areas: ['taipa', 'cotai'], title: { zh: '氹仔旧城与路氹', en: 'Taipa Village & Cotai' } }],
  coloane: [{ areas: ['coloane'], title: { zh: '路环渔村与海边', en: 'Coloane village & beach' } }],
};
const ISLAND_NAME: Record<Island, L> = {
  peninsula: { zh: '澳门半岛', en: 'Macau Peninsula' },
  taipa: { zh: '氹仔', en: 'Taipa' },
  coloane: { zh: '路环', en: 'Coloane' },
};

/** 把几个区域合成一天 */
function mergedTheme(group: Island[]): Theme {
  if (group.length === 1) return ISLAND_THEMES[group[0]][0];
  const parts = group.map((i) => ISLAND_THEMES[i][0].areas);
  return {
    areas: parts.flat(),
    groups: parts,
    title: { zh: group.map((i) => ISLAND_NAME[i].zh).join(' + '), en: group.map((i) => ISLAND_NAME[i].en).join(' + ') },
  };
}

/**
 * 按选择的区域定每天的片区：
 * - 天数够：每个选中的区域先各排一天，再轮到同一区域的第二个片区；
 * - 天数不够：把区域合并到同一天（相邻的氹仔和路环优先放一起），保证每个选中的区域都会去。
 * 有出发口岸时，第一天先玩离口岸最近的片区。
 */
function orderThemes(start: Port | undefined, islands: Island[], slots: number): Theme[] {
  const picked = (['peninsula', 'taipa', 'coloane'] as Island[]).filter((i) => islands.includes(i));
  let base: Theme[];
  // 没选区域、只玩一天：半岛 + 氹仔路氹（必去的地方都在这两处）
  if (!picked.length) base = slots <= 1 ? [mergedTheme(['peninsula', 'taipa'])] : THEMES;
  else if (slots >= picked.length)
    base = picked.length === 3 ? THEMES.concat(ISLAND_THEMES.taipa, ISLAND_THEMES.coloane) : [...picked.map((i) => ISLAND_THEMES[i][0]), ...picked.flatMap((i) => ISLAND_THEMES[i].slice(1))];
  else if (slots <= 1) base = [mergedTheme(picked)];
  else base = [mergedTheme(['peninsula']), mergedTheme(['taipa', 'coloane'])]; // 3 个区域、2 天
  if (picked.length === 3 && slots >= 3) base = [ISLAND_THEMES.peninsula[0], ISLAND_THEMES.taipa[0], ISLAND_THEMES.coloane[0], ISLAND_THEMES.peninsula[1]];
  if (!start) return base;
  const nearestArea = [...PLACES].sort((a, b) => km(a, start) - km(b, start))[0].area;
  // 合并的一天里，离口岸近的区域放前面
  base = base.map((t) => {
    if (!t.groups) return t;
    const groups = [...t.groups].sort((a, b) => Number(b.includes(nearestArea)) - Number(a.includes(nearestArea)));
    return { ...t, groups, areas: groups.flat() };
  });
  const first = base.findIndex((t) => t.areas.includes(nearestArea));
  return first <= 0 ? base : [...base.slice(first), ...base.slice(0, first)];
}

// ───────────────────────── 追星路线 ─────────────────────────
/** 选中的追星路线；勾了追星但没选具体路线时，按韩娱 / 内娱和游玩地点自动挑一条 */
export function pickIdolRoutes(prefs: Preferences): IdolRoute[] {
  if (!prefs.tags.includes('idol')) return [];
  const chosen = (prefs.idolRoutes ?? []).map(idolRouteById).filter(Boolean) as IdolRoute[];
  if (chosen.length) return chosen;
  const groups = (['kpop', 'cpop'] as const).filter((g) => prefs.tags.includes(g));
  const islands = prefs.islands ?? [];
  const pool = filterIdol(IDOL_ROUTES, [...groups]);
  const fit = pool.find((r) => !islands.length || r.islands.every((i) => islands.includes(i))) ?? pool.find((r) => r.islands.some((i) => islands.includes(i)));
  return fit ? [fit] : [];
}

function idolDay(route: IdolRoute): PlanDay {
  const src: Source = { kind: 'knowledge', title: IDOL_SOURCE_TITLE, fetchedAt: new Date().toISOString() };
  const stops: PlanStop[] = route.points.map((pt) => {
    const tips: L[] = [];
    if (pt.where) tips.push({ zh: `位置：${pt.where}`, en: `Where: ${pt.where}` });
    if (pt.note) tips.push({ zh: pt.note, en: pt.note });
    if (pt.kw) tips.push({ zh: `搜图关键词：${pt.kw}`, en: `Photo search: ${pt.kw}` });
    return {
      id: uid(),
      name: { zh: pt.name, en: pt.name },
      start: '09:30',
      minutes: pt.pass ? 10 : 40,
      lat: pt.lat,
      lng: pt.lng,
      tips,
      sources: pt.pass ? [] : [src],
      reminders: [],
      area: pt.area,
      resort: pt.resort,
      idol: { star: route.star, badge: pt.badge, pass: pt.pass },
    };
  });
  return {
    id: uid(),
    title: { zh: route.title, en: route.title },
    stops,
    idolRouteId: route.id,
    mapImage: route.map,
    mapStops: route.points.map((pt) => pt.name),
  };
}

/** 卡片上标「必去」「顺路」，永利缆车写明下午 4 点后去 */
function mustTips(stops: PlanStop[], alongside: Set<string> = new Set()) {
  stops.forEach((st) => {
    if (st.placeId === LATE_ID)
      st.tips = [{ zh: '必去 · 建议下午 4 点以后来：坐缆车绕表演湖一圈，傍晚还能看喷泉和亮灯。', en: 'Must-see · go after 4 pm for the lake, fountain and evening lights.' }, ...st.tips];
    else if (st.placeId && MUST.has(st.placeId) && !st.meal) st.tips = [{ zh: '必去', en: 'Must-see' }, ...st.tips];
    else if (st.placeId && alongside.has(st.placeId)) st.tips = [{ zh: '顺路：离前后的景点步行 10 分钟以内，走过去顺便看。', en: 'On the way: within a 10-min walk.' }, ...st.tips];
    if (st.placeId && COTAI_TRIO.has(st.placeId)) st.tips.push({ zh: '威尼斯人、巴黎人、伦敦人之间有室内通道，走过去不用出门。', en: 'The Venetian, Parisian and Londoner are linked indoors.' });
  });
}

// ───────────────────────── 团队推荐路线 ─────────────────────────
/**
 * 按标签挑推荐路线：家庭（带老人 / 带小孩）> 情侣 > 朋友 > 独自 > 拍照 > 美食。
 * 一个都没选、又连不上知乎时，用「单人出行」那套（第一次来、经典打卡）。
 */
export function pickCuratedSet(prefs: Preferences, offline = false): CuratedSetId | undefined {
  const t = new Set(prefs.tags);
  if (t.has('elder') && t.has('kids')) return 'oldyoung';
  if (t.has('elder')) return 'elder';
  if (t.has('kids')) return 'kids';
  if (t.has('family')) return 'oldyoung';
  if (t.has('couple')) return 'couple';
  if (t.has('friends')) return 'friends';
  if (t.has('solo')) return 'solo';
  if (t.has('photo')) return 'photo';
  if (t.has('food')) return 'food';
  return offline ? 'solo' : undefined;
}

interface CuratedDay {
  title: string;
  points: CuratedPoint[];
  maps: string[];
  /** 单条路线原样使用时，路线图上的地点顺序 */
  mapStops?: string[];
}

const ISLAND_ORDER: Island[] = ['peninsula', 'taipa', 'coloane'];
const routeIsland = (r: CuratedRoute) => r.islands[0];
const sightCount = (ps: CuratedPoint[]) => ps.filter((p) => p.kind === 'sight').length;

/** 几条路线合成一天：每条取核心点；岛的先后按总路程最短、永利缆车所在的岛放最后；午饭留第一段的，晚饭留最后一段的 */
function mergeRoutes(routes: CuratedRoute[], start?: Pt, end?: Pt): CuratedPoint[] {
  const slices = routes.map((r) => ({ r, ps: r.points.filter((p) => p.core && p.kind !== 'lunch' && p.kind !== 'dinner' && p.kind !== 'breakfast') }));
  const perms: (typeof slices)[] = [];
  const perm = (arr: typeof slices, acc: typeof slices) => (arr.length ? arr.forEach((x, i) => perm([...arr.slice(0, i), ...arr.slice(i + 1)], [...acc, x])) : perms.push(acc));
  perm(slices, []);
  let best = slices;
  let bestCost = Infinity;
  for (const order of perms) {
    const seq = order.flatMap((x) => x.ps);
    if (!seq.length) continue;
    let c = start ? km(start, seq[0]) : 0;
    for (let i = 1; i < seq.length; i++) c += km(seq[i - 1], seq[i]);
    if (end) c += km(seq[seq.length - 1], end);
    const lateAt = order.findIndex((x) => x.ps.some((p) => p.placeId === LATE_ID));
    if (lateAt >= 0 && lateAt !== order.length - 1) c += 10;
    if (c < bestCost) [best, bestCost] = [order, c];
  }
  const lunch = best[0].r.points.find((p) => p.kind === 'lunch');
  const dinner = best[best.length - 1].r.points.find((p) => p.kind === 'dinner');
  const out: CuratedPoint[] = [];
  best.forEach((x, k) => {
    const ps = [...x.ps];
    if (k === 0 && lunch) ps.splice(Math.min(2, ps.length), 0, lunch);
    out.push(...ps);
  });
  if (dinner) out.push(dinner);
  return out;
}

/** 必去的地方不在推荐路线里时补上（家庭类按文档避开大三巴台阶，不补） */
function addMust(points: CuratedPoint[], family: boolean): CuratedPoint[] {
  if (family) return points;
  const out = [...points];
  const has = (id: string) => out.some((p) => p.placeId === id);
  const islandsIn = new Set(out.map((p) => islandOfArea(p.area)));
  const dinnerAt = () => (out[out.length - 1]?.kind === 'dinner' ? out.length - 1 : out.length);
  const asPoint = (id: string): CuratedPoint => {
    const pl = placeById(id)!;
    return { name: pl.name.zh, kind: 'sight', placeId: id, lat: pl.lat, lng: pl.lng, area: pl.area, resort: pl.kind === 'casino-resort' || undefined, note: '必去（澳伴补充）' };
  };
  if (islandsIn.has('peninsula') && !has('ruins-st-paul')) out.splice(Math.min(1, out.length), 0, asPoint('ruins-st-paul'));
  if (islandsIn.has('taipa')) {
    for (const id of ['venetian', 'parisian-eiffel', 'londoner']) if (!has(id)) out.splice(dinnerAt(), 0, asPoint(id));
    if (!has(LATE_ID)) out.splice(dinnerAt(), 0, asPoint(LATE_ID));
  }
  return out;
}

/** 按天数和游玩地点，把推荐路线分配到每一天 */
export function curatedDays(setId: CuratedSetId, slots: number, islands: Island[], start?: Pt, end?: Pt): CuratedDay[] {
  if (slots <= 0) return [];
  const set = CURATED_SETS[setId];
  const family = setId === 'kids' || setId === 'elder' || setId === 'oldyoung';
  const inIslands = (p: CuratedPoint) => !islands.length || islands.includes(islandOfArea(p.area)!);
  const label = set.label;
  if (family) {
    const routes = setId === 'oldyoung' && slots >= 2 ? OLDYOUNG_TWO_DAYS : set.routes;
    const out = routes
      .slice(0, slots)
      .map((r) => ({ title: `${label}｜${r.title}`, points: r.points.filter(inIslands), maps: r.map ? [r.map] : [], mapStops: r.map ? MAP_STOPS[r.map] : undefined }))
      .filter((d) => sightCount(d.points) >= 2);
    // 天数比这套路线多：用同属「家庭出行」的另外两套补上（带路线图），已经去过的景点不重复
    const siblings: CuratedSetId[] = ({ kids: ['oldyoung', 'elder'], elder: ['oldyoung', 'kids'], oldyoung: ['elder', 'kids'] } as Record<string, CuratedSetId[]>)[setId];
    const key = (p: CuratedPoint) => p.placeId ?? p.name.replace(/[（(].*$/, '').trim();
    const seen = new Set(out.flatMap((d) => d.points.filter((p) => p.kind === 'sight').map(key)));
    const usedMaps = new Set(out.flatMap((d) => d.maps));
    for (const sid of siblings) {
      if (out.length >= slots) break;
      for (const r of CURATED_SETS[sid].routes) {
        if (out.length >= slots || (r.map && usedMaps.has(r.map))) continue;
        const pts = r.points.filter((p) => inIslands(p) && !(p.kind === 'sight' && seen.has(key(p))));
        if (sightCount(pts) < 3) continue;
        pts.filter((p) => p.kind === 'sight').forEach((p) => seen.add(key(p)));
        if (r.map) usedMaps.add(r.map);
        out.push({ title: `${CURATED_SETS[sid].label}｜${r.title}`, points: pts, maps: r.map ? [r.map] : [], mapStops: r.map ? MAP_STOPS[r.map] : undefined });
      }
    }
    return out;
  }
  let cands = set.routes.filter((r) => !islands.length || islands.includes(routeIsland(r)));
  // 没选区域、只玩一天：半岛 + 氹仔路氹（必去的都在这两处）
  if (!islands.length && slots === 1) cands = cands.filter((r) => routeIsland(r) !== 'coloane');
  cands.sort((a, b) => ISLAND_ORDER.indexOf(routeIsland(a)) - ISLAND_ORDER.indexOf(routeIsland(b)));
  let groups: CuratedRoute[][];
  if (slots >= cands.length) groups = cands.map((r) => [r]);
  else if (slots === 1) groups = [cands];
  else groups = [[cands[0]], cands.slice(1)]; // 3 个区域、2 天：半岛一天，氹仔 + 路环一天
  return groups.map((g, k) => {
    const first = k === 0;
    const last = k === groups.length - 1;
    const pts = g.length === 1 ? g[0].points : mergeRoutes(g, first ? start : undefined, last ? end : undefined);
    const title = g.length === 1 ? g[0].title : `${g.map((r) => ({ peninsula: '澳门半岛', taipa: '氹仔路氹', coloane: '路环' })[routeIsland(r)]).join(' + ')} 精华（推荐路线合并）`;
    return { title: `${label}｜${title}`, points: addMust(pts, false), maps: g.map((r) => r.map).filter(Boolean) as string[], mapStops: g.length === 1 && g[0].map ? MAP_STOPS[g[0].map] : undefined };
  });
}

const KIND_MINUTES: Record<CuratedPoint['kind'], number> = { sight: 50, breakfast: 40, lunch: 60, dinner: 70, snack: 20 };

function curatedStop(pt: CuratedPoint, setLabel: string, seedSources?: Record<string, Source[]>, pop: PopMap = {}): PlanStop {
  const src: Source = { kind: 'knowledge', title: CURATED_SOURCE(setLabel), fetchedAt: new Date().toISOString() };
  const meal = pt.kind === 'lunch' || pt.kind === 'dinner' ? pt.kind : undefined;
  const note: L[] = pt.note ? [{ zh: pt.note, en: pt.note }] : [];
  const place = pt.placeId ? placeById(pt.placeId) : undefined;
  if (place) {
    const base = stopFromPlace(place, seedSources?.[place.id], pop);
    return {
      ...base,
      name: { zh: pt.name, en: place.name.en },
      minutes: meal ? KIND_MINUTES[pt.kind] : pt.kind === 'snack' ? 20 : base.minutes,
      tips: [...note, ...base.tips],
      sources: [src, ...base.sources],
      meal,
      curated: true,
    };
  }
  return {
    id: uid(),
    name: { zh: pt.name, en: pt.name },
    start: '09:30',
    minutes: KIND_MINUTES[pt.kind],
    lat: pt.lat,
    lng: pt.lng,
    tips: note,
    sources: [src],
    reminders: [],
    meal,
    area: pt.area,
    resort: pt.resort,
    curated: true,
  };
}

// ───────────────────────── 按距离排路线 ─────────────────────────
type Pt = { lat: number; lng: number };
const centroid = (ps: Pt[]): Pt => ({ lat: ps.reduce((t, p) => t + p.lat, 0) / ps.length, lng: ps.reduce((t, p) => t + p.lng, 0) / ps.length });

/** 一个岛里的最短走法：从 from 进来，往 to 的方向离开；fixedLast（永利缆车）固定最后。地点不多，直接穷举 */
function bestPath(items: Place[], from?: Pt, to?: Pt, fixedLast?: Place): { seq: Place[]; cost: number } {
  const free = items.filter((p) => p !== fixedLast);
  const cost = (seq: Place[]) => {
    const all = fixedLast ? [...seq, fixedLast] : seq;
    let c = from && all.length ? km(from, all[0]) : 0;
    for (let i = 1; i < all.length; i++) c += km(all[i - 1], all[i]);
    if (to && all.length) c += km(all[all.length - 1], to);
    return c;
  };
  let best: Place[] = free;
  let bestCost = Infinity;
  if (free.length <= 7) {
    const perm = (arr: Place[], acc: Place[]) => {
      if (!arr.length) {
        const c = cost(acc);
        if (c < bestCost) [best, bestCost] = [acc, c];
        return;
      }
      arr.forEach((x, i) => perm([...arr.slice(0, i), ...arr.slice(i + 1)], [...acc, x]));
    };
    perm(free, []);
  } else {
    // 地点太多：最近邻
    const rest = [...free];
    const seq: Place[] = [];
    let here: Pt = from ?? rest[0];
    while (rest.length) {
      rest.sort((a, b) => km(a, here) - km(b, here));
      here = rest.shift()!;
      seq.push(here as Place);
    }
    [best, bestCost] = [seq, cost(seq)];
  }
  return { seq: fixedLast ? [...best, fixedLast] : best, cost: bestCost };
}

/**
 * 当天地点排顺序：
 * 1. 按岛分组（半岛 / 氹仔路氹 / 路环），一个岛玩完再去下一个，不走回头路；
 * 2. 岛的先后按总路程最短来定（从入境口岸进、往离开的口岸走）；永利皇宫缆车要下午 4 点后去，它所在的岛尽量放最后；
 * 3. 每个岛里穷举走法，挑总路程最短的。
 */
export function routeOrder(picks: Place[], start?: Pt, end?: Pt): Place[] {
  if (picks.length <= 1) return picks;
  const late = picks.find((p) => p.id === LATE_ID);
  const groups = new Map<Island, Place[]>();
  for (const p of picks) {
    const i = islandOfArea(p.area)!;
    groups.set(i, [...(groups.get(i) ?? []), p]);
  }
  const isl = [...groups.keys()];
  const orders: Island[][] = [];
  const perm = (arr: Island[], acc: Island[]) => (arr.length ? arr.forEach((x, i) => perm([...arr.slice(0, i), ...arr.slice(i + 1)], [...acc, x])) : orders.push(acc));
  perm(isl, []);
  let best: Place[] = picks;
  let bestCost = Infinity;
  for (const order of orders) {
    let from: Pt | undefined = start;
    let total = 0;
    const seq: Place[] = [];
    order.forEach((i, k) => {
      const items = groups.get(i)!;
      const nextIsl = order[k + 1];
      const to = nextIsl ? centroid(groups.get(nextIsl)!) : end;
      const r = bestPath(items, from, to, late && items.includes(late) ? late : undefined);
      seq.push(...r.seq);
      total += r.cost - (to ? km(r.seq[r.seq.length - 1], to) : 0);
      from = r.seq[r.seq.length - 1];
    });
    if (end) total += km(seq[seq.length - 1], end);
    // 永利缆车所在的岛不是最后一个：要在下午 4 点前离开再回来，加罚分
    if (late && islandOfArea(late.area) !== order[order.length - 1]) total += 10;
    if (total < bestCost) [best, bestCost] = [seq, total];
  }
  return best;
}

export interface GenerateOptions {
  /** 用户收藏里提到的地点，优先安排 */
  seedIds?: string[];
  /** 地点 → 来自收藏的出处 */
  seedSources?: Record<string, Source[]>;
  /** 知乎热度（lib/popularity.ts） */
  popularity?: PopMap;
  /** 连不上知乎：没选标签时也用团队推荐路线（单人出行那套） */
  offline?: boolean;
}

export function generatePlan(prefs: Preferences, opts: GenerateOptions = {}): Plan {
  const days = Math.min(Math.max(prefs.days || 2, 1), 5);
  const seeds = new Set(opts.seedIds ?? []);
  const perDay = isGentle(prefs) ? 3 : 4;
  const safe = safetyOn(prefs);
  const used = new Set<string>();
  const pop = opts.popularity ?? {};
  const budget = prefs.budget;
  const islands = prefs.islands ?? [];
  /** 在选中的游玩区域里（没选 = 不限） */
  const allowed = (p: Place) => !islands.length || islands.includes(islandOfArea(p.area)!);
  const byScore = (a: Place, b: Place) => score(b, prefs, seeds, pop) - score(a, prefs, seeds, pop);
  const heat = (p: Place) => pop[p.id]?.score ?? 0;
  /** 用餐：附近 1.5 公里内知乎上最热门、还没安排过的餐厅 */
  const restaurantNear = (near: Place | undefined, needNight: boolean) =>
    PLACES.filter(
      (p) =>
        p.kind === 'food' &&
        !p.snack &&
        !used.has(p.id) &&
        allowed(p) &&
        (!near || km(p, near) < 1.5) &&
        (!needNight || (p.nightOk && (!safe || p.mainStreet))),
    ).sort((a, b) => heat(b) - heat(a) || byScore(a, b))[0];

  const startPort = portById(prefs.startPort);
  const endPort = portById(prefs.endPort);
  const idolCount = pickIdolRoutes(prefs).slice(0, days).length;
  // 团队推荐路线：按标签挑一套，追星路线之后的天数先按它排
  const setId = pickCuratedSet(prefs, opts.offline);
  const cDays = setId
    ? curatedDays(setId, days - idolCount, islands, idolCount === 0 ? startPort : undefined, endPort)
    : [];
  const covered = new Set(cDays.flatMap((d) => d.points.map((p) => islandOfArea(p.area))));
  const themes = orderThemes(startPort, islands, days - idolCount - cDays.length).sort(
    (a, b) => Number(a.areas.some((x) => covered.has(islandOfArea(x)))) - Number(b.areas.some((x) => covered.has(islandOfArea(x)))),
  );
  const gentle = isGentle(prefs);
  const planDays: PlanDay[] = [];

  // 追星：每条选中的路线单独排一天，放在前面
  const idolRoutes = pickIdolRoutes(prefs).slice(0, days);
  for (const r of idolRoutes) {
    const day = idolDay(r);
    if (planDays.length === 0 && startPort) day.stops.unshift(portStop(startPort, 'start'));
    if (planDays.length === days - 1 && endPort) day.stops.push(portStop(endPort, 'end'));
    planDays.push(retimeDay({ ...day, budget, walkLimitKm: gentle ? 0.8 : undefined }));
  }

  // 团队推荐路线日：按文档里的顺序走，附路线图
  if (setId) {
    const label = CURATED_SETS[setId].label;
    cDays.forEach((cd, k) => {
      for (const p of cd.points) {
        if (p.placeId) used.add(p.placeId);
        // 「氹仔度假区（威尼斯人、伦敦人）」这类点：名字里提到的地点都算去过，后面的天不再重复
        if (p.kind === 'sight') findPlaces(p.name).forEach((x) => used.add(x.id));
      }
      const stops = cd.points.map((p) => curatedStop(p, label, opts.seedSources, pop));
      mustTips(stops);
      if (planDays.length === 0 && startPort) stops.unshift(portStop(startPort, 'start'));
      if (planDays.length === days - 1 && endPort) stops.push(portStop(endPort, 'end'));
      const day = retimeDay({ id: uid(), title: { zh: cd.title, en: cd.title }, stops, budget, walkLimitKm: gentle ? 0.8 : undefined, mapImages: cd.maps, mapStops: cd.mapStops, curatedSet: label });
      if (k === 0) day.advice = CURATED_SETS[setId].tips.map((t) => ({ zh: `${label}小提示：${t}`, en: t }));
      planDays.push(day);
    });
  }

  for (let d = planDays.length, k = 0; d < days; d++, k++) {
    const theme = themes[k % themes.length];
    const inTheme = (p: Place) => theme.areas.includes(p.area);
    const pool = PLACES.filter((p) => !used.has(p.id) && p.kind !== 'food' && allowed(p));
    // 优先当天片区；片区里不够 2 个地点时才跨区补（避免一天里来回跨海）
    // 按时间预算挑地点：白天（不含午餐）约 timeBudget 分钟，每站另算 15 分钟路程
    const timeBudget = perDay === 3 ? 270 : 360;
    const picks: Place[] = [];
    const isMust = (p: Place) => MUST.has(p.id);
    const alongside = new Set<string>();
    /** 每次挑一个：分数 + 离已选地点近（顺路）的加分；同一区域里离得近的地点会被一起排进来 */
    const greedy = (cands: Place[], chosen: Place[], canTake: (p: Place, chosen: Place[]) => boolean) => {
      const left = [...cands];
      while (left.length) {
        left.sort((x, y) => withNear(y, chosen) - withNear(x, chosen));
        const next = left.shift()!;
        if (canTake(next, chosen)) chosen.push(next);
      }
      return chosen;
    };
    const withNear = (p: Place, chosen: Place[]) => {
      const dist = chosen.length ? Math.min(...chosen.map((c) => km(c, p))) : 9;
      return score(p, prefs, seeds, pop) + (dist < 0.5 ? 4 : dist < 1 ? 2 : dist > 3 ? -2 : 0);
    };
    if (theme.groups && theme.groups.length > 1) {
      // 一天去几个区域：时间和站数平均分给每个区域，每个区域至少一站；跨区路程多算 20 分钟。必去的不受时间限制
      const n = theme.groups.length;
      const share = (timeBudget - 20 * (n - 1)) / n;
      const maxEach = Math.max(1, Math.floor((perDay + 1) / n));
      for (const areas of theme.groups) {
        const inGroup = pool.filter((x) => areas.includes(x.area));
        // 带老人 / 带小孩一天跑几个区域：这个区域有必去的就只去必去的
        const onlyMust = gentle && inGroup.some(isMust);
        const mine = greedy(onlyMust ? inGroup.filter(isMust) : inGroup, [], (p, chosen) => {
          const spent = chosen.reduce((t, x) => t + x.minutes + 15, 0);
          const full = stopCount([...chosen, p]) > maxEach || (chosen.length > 0 && spent + p.minutes > share);
          return !full || (isMust(p) && stopCount([...chosen, p]) <= maxEach + 1);
        });
        // 顺路：离已选地点 600 米内（步行约 10 分钟）的景点，不占站数名额，最多带 2 个（带老人小孩不加）
        if (!gentle) {
          const near = inGroup
            .filter((x) => !mine.includes(x) && x.minutes <= 45 && Math.min(...mine.map((m) => km(m, x))) < 0.6)
            .sort((x, y) => withNear(y, mine) - withNear(x, mine))
            .slice(0, 2);
          near.forEach((x) => alongside.add(x.id));
          mine.push(...near);
        }
        picks.push(...mine);
      }
    } else {
      const themed = pool.filter(inTheme);
      const ranked = themed.length >= 2 ? themed : [...themed, ...pool.filter((p) => !inTheme(p))];
      greedy(ranked, picks, (p, chosen) => {
        const spent = chosen.reduce((t, x) => t + x.minutes + 15, 0);
        const full = spent >= timeBudget || stopCount([...chosen, p]) > perDay + 2;
        // 时间满了就只再收必去的地点
        return !full || (isMust(p) && stopCount([...chosen, p]) <= perDay + 3);
      });
    }
    picks.forEach((p) => used.add(p.id));

    // 按真实距离排顺序：一个岛玩完再去下一个岛，不走回头路（见 routeOrder）
    const dayStart = d === 0 ? startPort : undefined;
    const dayEnd = d === days - 1 ? endPort : undefined;
    picks.splice(0, picks.length, ...routeOrder(picks, dayStart, dayEnd));
    const stops: PlanStop[] = picks.map((p) => stopFromPlace(p, opts.seedSources?.[p.id], pop));
    mustTips(stops, alongside);

    // 午餐插在 12 点左右
    const timed = retimeDay({ id: '', title: theme.title, stops }).stops;
    let lunchAt = timed.findIndex((s) => toMin(s.start) >= toMin('11:45'));
    if (lunchAt < 0) lunchAt = stops.length;
    const nearLunch = picks[Math.max(0, lunchAt - 1)];
    const lunchSpot = restaurantNear(nearLunch, false);
    if (lunchSpot) {
      used.add(lunchSpot.id);
      stops.splice(lunchAt, 0, { ...stopFromPlace(lunchSpot, opts.seedSources?.[lunchSpot.id], pop), meal: 'lunch', minutes: 50 });
    } else {
      stops.splice(lunchAt, 0, mealStop('lunch', nearLunch, budget));
    }

    // 下午小吃：第一次来或喜欢美食时，在午餐后某一站附近加一个知乎上热门的小吃店
    if ((prefs.tags.includes('first') || prefs.tags.includes('food') || budget === 'low') && !(gentle && theme.groups)) {
      const lunchIdx = stops.findIndex((x) => x.meal === 'lunch');
      const after = stops.map((x, i) => ({ x, i })).filter(({ x, i }) => i > lunchIdx && x.placeId && !x.meal);
      let best: { snack: Place; at: number } | undefined;
      for (const { x, i } of after) {
        const here = placeById(x.placeId!)!;
        const cand = PLACES.filter((p) => p.snack && !used.has(p.id) && allowed(p) && km(p, here) < 1.2).sort((a, b) => heat(b) - heat(a))[0];
        if (cand && (!best || heat(cand) > heat(best.snack))) best = { snack: cand, at: i + 1 };
      }
      if (best) {
        used.add(best.snack.id);
        stops.splice(best.at, 0, { ...stopFromPlace(best.snack, opts.seedSources?.[best.snack.id], pop), minutes: 30 });
      }
    }

    // 晚餐：片区里的美食街（主街、夜间友好）
    const lastPick = picks[picks.length - 1];
    const food =
      restaurantNear(lastPick, true) ??
      PLACES.filter(
        (p) =>
          p.kind === 'food' && !p.snack && !used.has(p.id) && allowed(p) && p.nightOk && p.mainStreet && inTheme(p) &&
          (!lastPick || islandOfArea(p.area) === islandOfArea(lastPick.area)),
      ).sort(
        (a, b) => heat(b) - heat(a),
      )[0];
    if (food) {
      used.add(food.id);
      stops.push({ ...stopFromPlace(food, opts.seedSources?.[food.id], pop), meal: 'dinner', minutes: 75 });
    } else {
      stops.push(mealStop('dinner', picks[picks.length - 1], budget));
    }

    // 夜间活动：只选适合夜间的地点；安全模式下还必须在主街
    if (perDay >= 4) {
      // 晚饭后的夜游只在晚饭附近（1.2 公里内、同一个岛）找，不再跨岛跑回去
      const dinner = stops[stops.length - 1];
      const here = dinner?.lat !== undefined && dinner.lng !== undefined ? { lat: dinner.lat, lng: dinner.lng } : undefined;
      const evening = here
        ? PLACES.filter(
            (p) =>
              !used.has(p.id) && allowed(p) && p.kind !== 'food' && p.nightOk && (!safe || p.mainStreet) &&
              islandOfArea(p.area) === islandOfArea(areaOf(dinner)) && km(p, here) < 1.2,
          ).sort(byScore)[0]
        : undefined;
      if (evening) {
        used.add(evening.id);
        stops.push({ ...stopFromPlace(evening, opts.seedSources?.[evening.id], pop), minutes: Math.min(evening.minutes, 60) });
      }
    }

    if (d === 0 && startPort) stops.unshift(portStop(startPort, 'start'));
    if (d === days - 1 && endPort) stops.push(portStop(endPort, 'end'));
    planDays.push(retimeDay({ id: uid(), title: theme.groups || (islands.length && !theme.areas.some((a) => a.startsWith('peninsula'))) ? theme.title : titleFor(picks, theme.title), stops, walkLimitKm: gentle ? 0.8 : undefined, budget }));
  }
  for (const day of planDays) day.advice = [...dayAdvice(budget, day.stops), ...(day.advice ?? [])];

  const plan: Plan = {
    id: uid(),
    days: planDays,
    checklist: [
      { id: uid(), text: { zh: '港澳通行证和有效签注', en: 'Travel permit / passport and visa' }, done: false },
      { id: uid(), text: { zh: '手机漫游或澳门电话卡', en: 'Roaming or a local SIM' }, done: false },
      { id: uid(), text: { zh: '少量港币或澳门元现金', en: 'Some HKD or MOP cash' }, done: false },
      { id: uid(), text: { zh: '舒适的步行鞋（半岛斜坡多）', en: 'Comfortable shoes (many slopes)' }, done: false },
      { id: uid(), text: { zh: '雨伞或防晒用品', en: 'Umbrella or sun protection' }, done: false },
      ...(budget === 'low'
        ? [{ id: uid(), text: { zh: '澳门通（便利店可买，登记后巴士 3 澳门元一程）', en: 'Macau Pass (registered: MOP 3 bus fares)' }, done: false }]
        : [{ id: uid(), text: { zh: '手机装好高德地图，可以直接叫的士', en: 'Amap installed for calling taxis' }, done: false }]),
    ],
    updatedAt: new Date().toISOString(),
    offline: opts.offline || undefined,
    curated: setId ? CURATED_SETS[setId].label : undefined,
  };
  return attachReminders(plan, prefs);
}

// ───────────────────────── 修改计划 ─────────────────────────
export interface EditResult {
  plan: Plan;
  summary: L;
  changed: boolean;
}

const finish = (plan: Plan, prefs: Preferences, summary: L, changed = true): EditResult => ({
  plan: attachReminders({ ...plan, days: plan.days.map(retimeDay), updatedAt: new Date().toISOString() }, prefs),
  summary,
  changed,
});

const dayLabel = (i: number): L => ({ zh: `第 ${i + 1} 天`, en: `Day ${i + 1}` });

function locate(plan: Plan, placeId: string): { d: number; s: number } | null {
  for (let d = 0; d < plan.days.length; d++) {
    const s = plan.days[d].stops.findIndex((x) => x.placeId === placeId);
    if (s >= 0) return { d, s };
  }
  return null;
}

/** 插入位置：上午 = 午餐前，下午 = 午餐后、晚餐前，晚上 = 晚餐后 */
function slotIndex(day: PlanDay, slot?: 'morning' | 'afternoon' | 'evening'): number {
  const lunch = day.stops.findIndex((s) => s.meal === 'lunch');
  const dinner = day.stops.findIndex((s) => s.meal === 'dinner');
  if (slot === 'morning') return lunch >= 0 ? lunch : 0;
  if (slot === 'evening') return dinner >= 0 ? dinner + 1 : day.stops.length;
  return dinner >= 0 ? dinner : day.stops.length; // 默认下午
}

export function moveStop(plan: Plan, prefs: Preferences, place: Place, dayIdx: number, slot?: 'morning' | 'afternoon' | 'evening'): EditResult {
  const days = plan.days.map((d) => ({ ...d, stops: [...d.stops] }));
  if (dayIdx < 0 || dayIdx >= days.length) return finish(plan, prefs, { zh: `计划里没有${dayLabel(dayIdx).zh}。`, en: `There is no ${dayLabel(dayIdx).en}.` }, false);
  const at = locate(plan, place.id);
  const stop = at ? days[at.d].stops.splice(at.s, 1)[0] : stopFromPlace(place);
  days[dayIdx].stops.splice(slotIndex(days[dayIdx], slot), 0, stop);
  const slotZh = slot === 'morning' ? '上午' : slot === 'evening' ? '晚上' : slot === 'afternoon' ? '下午' : '';
  const slotEn = slot ? ` ${slot}` : '';
  let warnZh = '';
  let warnEn = '';
  if (slot === 'evening' && safetyOn(prefs) && (!place.nightOk || !place.mainStreet)) {
    warnZh = ' 注意：这里晚上照明可能不足，我在卡片上加了安全提醒。';
    warnEn = ' Note: it may be poorly lit at night — I added a safety reminder to the card.';
  }
  return finish({ ...plan, days }, prefs, {
    zh: `已把${place.name.zh}${at ? '挪到' : '加到'}${dayLabel(dayIdx).zh}${slotZh}。${warnZh}`,
    en: `${at ? 'Moved' : 'Added'} ${place.name.en} to ${dayLabel(dayIdx).en}${slotEn}.${warnEn}`,
  });
}

export function removePlace(plan: Plan, prefs: Preferences, place: Place): EditResult {
  const at = locate(plan, place.id);
  if (!at) return finish(plan, prefs, { zh: `计划里没有${place.name.zh}。`, en: `${place.name.en} isn't in the plan.` }, false);
  const days = plan.days.map((d, i) => (i === at.d ? { ...d, stops: d.stops.filter((_, j) => j !== at.s) } : d));
  return finish({ ...plan, days }, prefs, { zh: `已从${dayLabel(at.d).zh}删掉${place.name.zh}。`, en: `Removed ${place.name.en} from ${dayLabel(at.d).en}.` });
}

export function addPlace(plan: Plan, prefs: Preferences, place: Place, dayIdx?: number): EditResult {
  if (locate(plan, place.id)) return finish(plan, prefs, { zh: `${place.name.zh}已经在计划里了。`, en: `${place.name.en} is already in the plan.` }, false);
  let target = dayIdx;
  if (target === undefined) {
    // 放进同片区最多的那一天
    let best = 0;
    let bestCount = -1;
    plan.days.forEach((d, i) => {
      const c = d.stops.filter((s) => s.placeId && placeById(s.placeId)?.area === place.area).length;
      if (c > bestCount) {
        best = i;
        bestCount = c;
      }
    });
    target = best;
  }
  return moveStop(plan, prefs, place, target, isNightPlace(place, prefs) ? 'evening' : 'afternoon');
}

const isNightPlace = (p: Place, prefs: Preferences) => p.kind === 'food' && p.nightOk && (!safetyOn(prefs) || p.mainStreet);

/** 「第 N 天（下午）轻松点」：去掉分数最低的 1 个非固定、非用餐站点 */
export function relaxDay(plan: Plan, prefs: Preferences, dayIdx: number, part?: 'morning' | 'afternoon'): EditResult {
  const day = plan.days[dayIdx];
  if (!day) return finish(plan, prefs, { zh: `计划里没有${dayLabel(dayIdx).zh}。`, en: `There is no ${dayLabel(dayIdx).en}.` }, false);
  const lunch = day.stops.findIndex((s) => s.meal === 'lunch');
  const candidates = day.stops
    .map((s, i) => ({ s, i }))
    .filter(({ s, i }) => !s.fixed && !s.meal && s.placeId)
    .filter(({ i }) => (part === 'morning' ? i < lunch : part === 'afternoon' ? i > lunch : true))
    .sort((a, b) => {
      const pa = placeById(a.s.placeId!)!;
      const pb = placeById(b.s.placeId!)!;
      return score(pa, prefs, new Set()) - score(pb, prefs, new Set()) || b.s.minutes - a.s.minutes;
    });
  if (!candidates.length) return finish(plan, prefs, { zh: '这段时间已经很空了，不用再减。', en: 'That part of the day is already light.' }, false);
  const drop = candidates[0];
  const days = plan.days.map((d, i) => (i === dayIdx ? { ...d, stops: d.stops.filter((_, j) => j !== drop.i) } : d));
  const partZh = part === 'morning' ? '上午' : part === 'afternoon' ? '下午' : '';
  return finish({ ...plan, days }, prefs, {
    zh: `好的，${dayLabel(dayIdx).zh}${partZh}去掉了${drop.s.name.zh}，多留些时间慢慢逛、休息。`,
    en: `Done — dropped ${drop.s.name.en} from ${dayLabel(dayIdx).en} to leave more breathing room.`,
  });
}

/** 下雨或台风：把户外地点换成同片区附近的室内地点 */
export function rainSwap(plan: Plan, prefs: Preferences, dayIdx?: number): EditResult {
  const usedIds = new Set(plan.days.flatMap((d) => d.stops.map((s) => s.placeId).filter(Boolean) as string[]));
  const swapped: string[] = [];
  const days = plan.days.map((d, i) => {
    if (dayIdx !== undefined && i !== dayIdx) return d;
    return {
      ...d,
      stops: d.stops.map((s) => {
        const p = s.placeId ? placeById(s.placeId) : undefined;
        if (!p || p.indoor || s.meal) return s;
        const alt = PLACES.filter((x) => x.indoor && !usedIds.has(x.id)).sort((a, b) => km(a, p) - km(b, p))[0];
        if (!alt) return s;
        usedIds.add(alt.id);
        swapped.push(`${p.name.zh}→${alt.name.zh}`);
        return stopFromPlace(alt);
      }),
    };
  });
  if (!swapped.length) return finish(plan, prefs, { zh: '没有可替换的户外地点。', en: 'No outdoor stops to swap.' }, false);
  return finish({ ...plan, days }, prefs, {
    zh: `已把户外地点换成室内：${swapped.join('，')}。`,
    en: `Swapped ${swapped.length} outdoor stop(s) for indoor ones.`,
  });
}

/** 订单导入：酒店入住、退房等固定项 */
export function addFixedStop(plan: Plan, prefs: Preferences, item: { title: string; dayIndex: number; time: string; address?: string }): EditResult {
  const days = plan.days.map((d) => ({ ...d, stops: [...d.stops] }));
  const i = Math.min(Math.max(item.dayIndex, 0), days.length - 1);
  const stop: PlanStop = {
    id: uid(),
    name: { zh: item.title, en: item.title },
    start: item.time,
    minutes: 30,
    tips: item.address ? [{ zh: item.address, en: item.address }] : [],
    sources: [{ kind: 'booking', title: '订单导入', fetchedAt: new Date().toISOString() }],
    reminders: [],
    fixed: true,
  };
  const idx = days[i].stops.findIndex((s) => toMin(s.start) > toMin(item.time));
  days[i].stops.splice(idx < 0 ? days[i].stops.length : idx, 0, stop);
  return finish({ ...plan, days }, prefs, { zh: `已把「${item.title}」加到${dayLabel(i).zh} ${item.time}。`, en: `Added "${item.title}" to ${dayLabel(i).en} at ${item.time}.` });
}

export { isNight };

/** 用户手动调整后（排序、删除、改时间），重算时间、交通和提醒；纯计算，前端离线也能用 */
export function recompute(plan: Plan, prefs: Preferences): Plan {
  return attachReminders({ ...plan, days: plan.days.map(retimeDay), updatedAt: new Date().toISOString() }, prefs);
}

/**
 * 「从 A 到 B 怎么去」：用和计划本同一套规则算步行 / 发财车 / 巴士 / 打车，
 * 给助手直接回答（不消耗知乎额度，断网也能算）。
 */
export type Endpoint = Place | Port;
const isPort = (x: Endpoint): x is Port => 'aliases' in x && !('kind' in x);
const epStop = (x: Endpoint): PlanStop =>
  isPort(x) ? { id: uid(), name: x.name, start: '09:00', minutes: 0, lat: x.lat, lng: x.lng, tips: [], sources: [], reminders: [], port: true } : stopFromPlace(x);
export function howToGo(a: Endpoint, b: Endpoint): { text: string; card: AnswerCard } {
  const A = epStop(a);
  const B = epStop(b);
  const d = km({ lat: a.lat, lng: a.lng }, { lat: b.lat, lng: b.lng });
  const dist = d < 1 ? `${Math.round(d * 1000 / 50) * 50} 米` : `${d.toFixed(1)} 公里`;
  const points: CardPoint[] = [];
  const lines: string[] = [];
  const walkMin = Math.round((d * 1.3 / 4.5) * 60);
  if (d < 1.6) {
    points.push({ icon: '🚶', title: '步行', text: `约 ${walkMin} 分钟，最方便` });
    lines.push(`- 🚶 步行：约 ${walkMin} 分钟。`);
  }
  const mid = leg(A, B, 0.01, 14 * 60, 'mid');
  const low = leg(A, B, 0.01, 14 * 60, 'low');
  const taxi = leg(A, B, 0.01, 10 * 60, 'high');
  if (mid?.text.mode === 'shuttle') {
    points.push({ icon: '🆓', title: '发财车', text: `${mid.text.zh}（免费）` });
    lines.push(`- 🆓 发财车：${mid.text.zh}，免费，不用是住客。`);
  }
  if (d >= 1 && low) {
    points.push({ icon: '🚌', title: '巴士', text: `${low.text.zh}，6 澳门元（澳门通 3 元）` });
    lines.push(`- 🚌 巴士：${low.text.zh}，6 澳门元（登记澳门通 3 元），用「澳门出行」App 查具体线路。`);
  }
  if (d >= 0.8 && taxi) {
    const fare = taxiFare(d, A, isPort(b) ? undefined : b.area);
    points.push({ icon: '🚕', title: '打车', text: `${taxi.text.zh}，约 ${fare} 澳门元` });
    lines.push(`- 🚕 打车：${taxi.text.zh}，约 ${fare} 澳门元（按里程估算，以计价器为准）。上车：${pickup(A).zh}。`);
  }
  const best = d < 1.6 ? '步行就到' : mid?.text.mode === 'shuttle' ? '有免费发财车可坐' : d > 3 ? '打车最省事，省钱就坐巴士' : '打车或坐巴士都行';
  const headline = `${a.name.zh} → ${b.name.zh}：直线约 ${dist}，${best}`;
  const warn = d >= 1.6 ? '下午 4–5 点的士交班，比较难打车，提前叫车或改坐巴士' : undefined;
  return {
    text: `从${a.name.zh}到${b.name.zh}直线约 ${dist}。\n\n${lines.join('\n')}\n\n下午 4–5 点的士交班比较难打车；时间和车费是估算，出发前用高德或「澳门出行」看实时路线。`,
    card: { headline, points: points.slice(0, 4), warn },
  };
}
