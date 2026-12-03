/**
 * 旅途中随手记的「实际情况」：点一下就记下，写知乎回答时变成带时间的新鲜信息。
 * 只记用户自己点选的事实，草稿里不会编造没记录的内容。
 */
import type { PlanStop } from './types';

export interface FeedbackOption {
  id: string;
  label: { zh: string; en: string };
  /** 写进回答的句子；at = 实际到达时间（这一行开头已经写了时间时传空字符串） */
  say: (at: string) => string;
  /** 只在某些站显示 */
  when?: (s: PlanStop) => boolean;
}

const shuttle = (s: PlanStop) => s.transport?.mode === 'shuttle';

export const FEEDBACK: FeedbackOption[] = [
  { id: 'queue-short', label: { zh: '基本不用排队', en: 'No queue' }, say: (at) => `${at ? `${at} ` : ''}到的时候基本不用排队` },
  { id: 'queue-long', label: { zh: '排队很久', en: 'Long queue' }, say: (at) => `${at ? `${at} ` : ''}到的时候排了挺久的队` },
  { id: 'crowd-low', label: { zh: '人很少', en: 'Quiet' }, say: (at) => (at ? `${at} 左右人很少` : '人很少') },
  { id: 'crowd-high', label: { zh: '人很多', en: 'Crowded' }, say: (at) => (at ? `${at} 左右人很多` : '人很多') },
  { id: 'worth', label: { zh: '值得专门去', en: 'Worth it' }, say: () => '值得专门去一趟' },
  { id: 'skip', label: { zh: '可以不去', en: 'Skippable' }, say: () => '个人觉得可以不去' },
  { id: 'cash-only', label: { zh: '只收现金', en: 'Cash only' }, say: () => '只收现金，记得带零钱' },
  { id: 'price-changed', label: { zh: '价格和网上不一样', en: 'Prices changed' }, say: () => '价格和网上攻略写的不一样了' },
  { id: 'closed', label: { zh: '去的时候没开门', en: 'Was closed' }, say: (at) => `${at ? `${at} ` : ''}去的时候没开门` },
  { id: 'elder-ok', label: { zh: '带老人也走得动', en: 'Easy for seniors' }, say: () => '带老人也走得动，路比较平' },
  { id: 'steep', label: { zh: '坡很陡', en: 'Steep' }, say: () => '坡比较陡，老人小孩要量力' },
  { id: 'dark-street', label: { zh: '晚上附近小路很暗', en: 'Dark side streets at night' }, say: () => '晚上附近的小路很暗，建议走主街' },
  { id: 'bus-fast', label: { zh: '发财车等了不到 10 分钟', en: 'Shuttle: <10 min wait' }, say: () => '发财车等了不到 10 分钟就上车了', when: shuttle },
  { id: 'bus-slow', label: { zh: '发财车等了 20 分钟以上', en: 'Shuttle: 20+ min wait' }, say: () => '发财车等了 20 分钟以上，赶时间可以直接打车', when: shuttle },
];

export const feedbackFor = (s: PlanStop) => FEEDBACK.filter((f) => !f.when || f.when(s));
export const feedbackById = (id: string) => FEEDBACK.find((f) => f.id === id);
