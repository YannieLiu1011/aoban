// 全项目共用的数据结构

export type Lang = 'zh' | 'en';

/** 偏好标签 */
export type PrefTag =
  | 'first' // 第一次来澳门
  | 'history' // 历史感
  | 'quiet' // 人少
  | 'food' // 美食
  | 'photo' // 拍照
  | 'budget' // 省钱
  | 'relaxed' // 轻松节奏
  | 'solo' // 独自出行
  | 'female' // 女生出行
  | 'family' // 家庭出游（二级标签，下面还可以选带老人 / 带小孩）
  | 'nature' // 自然海边
  // ── 调整偏好页的分级标签 ──
  | 'idol' // 一级：追星
  | 'kpop' // 二级：韩娱
  | 'cpop' // 二级：内娱
  | 'trip' // 一级：出游
  | 'couple' // 二级：情侣
  | 'friends' // 二级：朋友
  | 'elder' // 三级（家庭）：带老人
  | 'kids'; // 三级（家庭）：带小孩

/** 预算档位（每人，澳门元/人民币都按这三档理解） */
export type Budget = 'low' | 'mid' | 'high';

/** 想去的区域：澳门半岛 / 氹仔岛（含路氹） / 路环岛 */
export type Island = 'peninsula' | 'taipa' | 'coloane';

export interface Preferences {
  tags: PrefTag[];
  /** 从对话里提取的自由偏好，如「不吃辣」 */
  notes: string[];
  lang: Lang;
  /** 夜间安全模式：null = 跟随偏好自动判断 */
  safetyMode: boolean | null;
  days: number;
  /** 从哪个口岸出发 / 最后回到哪个口岸（PORTS 的 id） */
  startPort?: string;
  endPort?: string;
  /** 预算：low = 0–1000，mid = 1000–3000，high = 3000 以上 */
  budget?: Budget;
  /** 游玩地点多选；空 = 不限 */
  islands?: Island[];
  /** 追星：选中的明星同款路线（lib/idol.ts 的 id） */
  idolRoutes?: string[];
}

export type SourceKind = 'experience' | 'official' | 'knowledge' | 'favorite' | 'booking';

/** 每条建议的出处 */
export interface Source {
  kind: SourceKind;
  title: string;
  url?: string;
  /** 获取时间 ISO */
  fetchedAt: string;
  /** 示例数据标记：真实接口接通前为 true */
  demo?: boolean;
}

export type ReminderLevel = 'info' | 'warn' | 'safety';

export interface Reminder {
  id: string;
  level: ReminderLevel;
  text: { zh: string; en: string };
  source?: Source;
}

export interface Place {
  id: string;
  name: { zh: string; en: string };
  area: 'peninsula-center' | 'peninsula-south' | 'peninsula-east' | 'taipa' | 'cotai' | 'coloane';
  lat: number;
  lng: number;
  kind: 'sight' | 'food' | 'street' | 'museum' | 'casino-resort' | 'nature';
  tags: PrefTag[];
  indoor: boolean;
  /** 建议游玩分钟数 */
  minutes: number;
  /** 人少的建议时段 */
  quietTip?: { zh: string; en: string };
  /** 是否位于主街、人流多、夜间照明较好（团队实地核实后维护） */
  mainStreet: boolean;
  /** 适合傍晚/夜间去 */
  nightOk: boolean;
  /** 门票：0 = 免费，null = 未知 */
  ticket: number | null;
  /** 小吃甜品店（蛋挞、猪扒包、双皮奶等）：不当正餐，安排成下午的小吃站 */
  snack?: boolean;
  blurb: { zh: string; en: string };
}

export interface PlanStop {
  id: string;
  placeId?: string;
  name: { zh: string; en: string };
  /** HH:mm */
  start: string;
  minutes: number;
  lat?: number;
  lng?: number;
  /** 到这一站的交通；mode=shuttle 表示坐发财车，warn 表示发财车已收班等需要注意的情况 */
  transport?: {
    zh: string;
    en: string;
    mode?: 'walk' | 'taxi' | 'shuttle' | 'bus';
    warn?: { zh: string; en: string };
    /** 按预算给的出行建议：在哪里打车、坐什么车 */
    advice?: { zh: string; en: string };
  };
  tips: { zh: string; en: string }[];
  sources: Source[];
  reminders: Reminder[];
  note?: string;
  /** 来自订单导入的固定项（如酒店入住），重排时间时保持原时间 */
  fixed?: boolean;
  meal?: 'lunch' | 'dinner';
  /** 知乎热度：被多少篇内容提到 */
  hot?: number;
  /** 口岸（出发或返回） */
  port?: boolean;
  /** 点「我到了」时的实际时间 HH:mm（写知乎回答时用） */
  /** 旧版本记录的到达时间（只用来兼容老数据，新版本不再记时间） */
  arrivedAt?: string;
  /** 点过「我到了」：只记打卡，不记时间 */
  arrived?: boolean;
  /** 旅途中随手记的实际情况（lib/feedback.ts 里的选项） */
  feedback?: string[];
  /** 所在片区（追星路线的点位不在地点库里，靠这个判断在哪里打车） */
  area?: Place['area'];
  /** 酒店度假村（门口有的士站、发财车） */
  resort?: boolean;
  /** 追星路线上的点位：同款明星、可信度标记 */
  idol?: { star: string; badge?: string; pass?: boolean };
  /** 来自团队整理的推荐路线 */
  curated?: boolean;
}

export interface PlanDay {
  id: string;
  title: { zh: string; en: string };
  stops: PlanStop[];
  /** 当天出发时间 HH:mm，默认 09:30 */
  startAt?: string;
  /** 「我到了」：某一站按实际到达时间开始，后面的行程跟着顺延 */
  anchor?: { stopId: string; at: string };
  /** 超过这个距离就建议打车（公里）；带老人或想少走路时更短 */
  walkLimitKm?: number;
  /** 第一次在这一天点「我到了」的日期 YYYY-MM-DD */
  date?: string;
  /** 预算档位：决定两站之间建议怎么走 */
  budget?: Budget;
  /** 当天的出行建议（按预算） */
  advice?: { zh: string; en: string }[];
  /** 追星路线：路线 id 和规划好的路线地图 */
  idolRouteId?: string;
  mapImage?: string;
  /** 团队推荐路线的路线图（一天合并了几条路线时有多张） */
  mapImages?: string[];
  /** 路线图上的地点（按顺序）：当天的地点和它完全一致才显示这张图，否则显示自动生成的路线图 */
  mapStops?: string[];
  /** 按哪个标签的推荐路线排的，如「单人出行」 */
  curatedSet?: string;
}

export interface ChecklistItem {
  id: string;
  text: { zh: string; en: string };
  done: boolean;
}

export interface Plan {
  id: string;
  days: PlanDay[];
  checklist: ChecklistItem[];
  updatedAt: string;
  /** 连不上知乎接口，用团队整理的推荐路线展示 */
  offline?: boolean;
  /** 用了哪个标签的推荐路线 */
  curated?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  sources?: Source[];
  /** 助手对计划本做了修改时的说明 */
  planChanged?: boolean;
  /** 长回答压缩后的要点卡 */
  card?: AnswerCard;
}

export interface CardPoint {
  icon: string;
  title: string;
  text: string;
}
export interface AnswerCard {
  /** 一句话结论 */
  headline: string;
  points: CardPoint[];
  /** 最需要注意的一条 */
  warn?: string;
}

/** 游客收藏的回答（只存在这台手机的浏览器里） */
export interface SavedAnswer {
  id: string;
  /** 原消息 id，用来判断是否已收藏 */
  msgId: string;
  question: string;
  text: string;
  card?: AnswerCard;
  sources?: Source[];
  at: string;
}

export interface SuggestedQuestion {
  title: string;
  url?: string;
  excerpt?: string;
  demo?: boolean;
  /** waiting = 正在等人回答（问题发现）；hot = 热门老问题（知乎搜索，浏览量大） */
  kind?: 'waiting' | 'hot';
  /** 热门问题下高赞回答的赞同数 */
  heat?: number;
}

export interface DiscoverItem {
  id: string;
  kind: 'event' | 'hot';
  title: string;
  summary: string;
  url?: string;
  when?: string;
  placeHint?: { id?: string; name: { zh: string; en: string }; lat?: number; lng?: number };
  /** 知乎热榜提供的缩略图 */
  image?: string;
  source: Source;
}

export interface QuotaInfo {
  capability: string;
  name?: string;
  used: number;
  limit: number;
}

export interface ZhihuUser {
  id: string;
  name: string;
  avatar?: string;
}

/** 这一站是否已打卡（兼容旧数据里的 arrivedAt） */
export const isArrived = (s: { arrived?: boolean; arrivedAt?: string }) => Boolean(s.arrived || s.arrivedAt);

/** 当天行程是否和提前做好的路线图完全一致（口岸、订单不算；顺序、地点都要一样） */
export function mapMatches(day: { stops: { name: { zh: string }; placeId?: string; port?: boolean; fixed?: boolean }[]; mapStops?: string[] }): boolean {
  if (!day.mapStops?.length) return false;
  const names = day.stops.filter((s) => !s.port && !s.fixed).map((s) => s.placeId ?? s.name.zh);
  return names.length === day.mapStops.length && names.every((n, i) => n === day.mapStops![i]);
}
