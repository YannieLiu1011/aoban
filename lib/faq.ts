/**
 * 游客常见问题：澳伴整理好的答案（来自官方信息和已核对的资料），
 * 命中就直接回答，不消耗知乎额度，断网也准确；知乎直答用在这些问题之外。
 */
import knowledge from '@/data/knowledge.json';
import type { AnswerCard, Source } from './types';

export interface Faq {
  id: string;
  cat: '过关' | '交通' | '花钱' | '规矩' | '安全' | '玩';
  q: string;
  /** 命中规则：全部满足才算 */
  match: RegExp[];
  card: AnswerCard;
  text: string;
  sources: { title: string; url?: string }[];
}

const k = knowledge;
const DSAT = { title: '澳门交通事务局（巴士、的士收费）', url: 'https://www.dsat.gov.mo' };
const GUIDE = { title: '澳门口岸通关及交通指南（2026）', url: 'https://citiesinsider.com/country/china/macao/border-crossings/zh' };
const BUS = { title: '澳门公共巴士系统指南（2026，数据来自交通事务局）', url: 'https://citiesinsider.com/country/china/macao/public-buses/zh' };

export const FAQS: Faq[] = [
  {
    id: 'shuttle',
    cat: '交通',
    q: '免费发财车怎么坐？',
    match: [/发财车|发财巴|接驳|穿梭巴士|免费.*(车|巴士)/],
    card: {
      headline: '口岸、码头到各大酒店都有免费发财车，不用买票、不用是住客',
      points: [
        { icon: '📍', title: '在哪坐', text: '关闸、横琴口岸、港珠澳大桥口岸、外港码头、氹仔码头' },
        { icon: '⏰', title: '班次', text: '一般 5–20 分钟一班，多数晚上 8 点到 10 点半之间收班' },
        { icon: '🧭', title: '技巧', text: '先坐到离目的地最近的酒店，再步行或换车' },
      ],
      warn: '横琴口岸方向收班最早，晚上回程别只指望发财车',
    },
    text: k.shuttle.zh,
    sources: k.shuttle.sources,
  },
  {
    id: 'port-crowd',
    cat: '过关',
    q: '关闸 / 横琴口岸什么时候人少？',
    match: [/关闸|横琴|口岸|过关|通关/, /人少|少一些|少点|人多|排队|几点|什么时候|时间|开到|开门|关门|24/],
    card: {
      headline: '横琴口岸 24 小时通关；关闸每天 06:00–01:00，错开周末和节假日的早晚高峰最快',
      points: [
        { icon: '⏰', title: '开放时间', text: '横琴口岸 24 小时；关闸（拱北）06:00 开、次日 01:00 关' },
        { icon: '👥', title: '人少时段', text: '工作日白天比周末快；节假日、下班时段和晚上返程人最多' },
        { icon: '🪪', title: '证件', text: '内地居民带港澳通行证和有效签注；横琴是「合作查验、一次放行」，排一次队' },
      ],
      warn: '节假日和周末傍晚返程排队可能很久，预留充足时间',
    },
    text:
      '**开放时间**\n- 横琴口岸：24 小时通关，采用「合作查验、一次放行」，一个大楼里排一次队就能过两边。\n- 关闸（对面是拱北）：每天 06:00 开关，次日 01:00 闭关。\n\n**怎样人少**\n- 工作日白天比周末、节假日快；节假日、下班时段和晚上返程最挤。\n- 住路氹、氹仔的走横琴口岸更近；住半岛的走关闸更近。\n\n**证件**：内地居民带港澳通行证和有效签注。',
    sources: [GUIDE, { title: '新快报：横琴口岸 24 小时通关，拱北 06:00–01:00', url: 'https://news.ifeng.com/c/7fos9OwBFje' }],
  },
  {
    id: 'cable',
    cat: '玩',
    q: '永利皇宫缆车什么时候去最好？',
    match: [/永利|缆车|喷泉/],
    card: {
      headline: '下午 4 点后去永利皇宫，坐免费观光缆车看表演湖和喷泉',
      points: [
        { icon: '🚡', title: '观光缆车', text: '免费乘坐，绕表演湖一圈，傍晚和夜景最好看' },
        { icon: '⛲', title: '喷泉', text: '湖面喷泉表演白天到晚上定时上演，具体以酒店当天公布为准' },
        { icon: '🚌', title: '怎么去', text: '口岸和码头有发财车直达，路氹各酒店之间可步行或坐接驳' },
      ],
    },
    text: '永利皇宫的观光缆车免费，沿表演湖绕行，傍晚和夜景最好看，澳伴会把它排在下午 4 点以后。湖面喷泉定时表演，具体场次以酒店当天公布为准。口岸、码头有发财车直达。',
    sources: [{ title: '澳伴团队整理 · 推荐路线' }],
  },
  {
    id: 'taxi',
    cat: '交通',
    q: '打车多少钱？好打吗？',
    match: [/打车|的士|出租车|计程车|叫车|uber|滴滴/i],
    card: {
      headline: '的士起步 21 澳门元（首 1.6 公里），之后每 220 米 2 元',
      points: [
        { icon: '💰', title: '收费', text: '起步 21 澳门元，每 220 米 2 元；行李每件 3 元' },
        { icon: '🚕', title: '在哪打', text: '酒店大堂、口岸都有的士站，排队上车最稳' },
        { icon: '⏰', title: '难打时段', text: '下午 4–5 点交班、下雨和节假日很难打，提前叫车' },
        { icon: '📱', title: '叫车', text: '用「澳门电召的士」App；滴滴、Uber 在澳门不能用' },
      ],
      warn: '机场、码头、口岸上车会另收附加费，以计价器为准',
    },
    text:
      '- 收费：起步 21 澳门元（首 1.6 公里），之后每 220 米 2 元，等候每 55 秒 2 元，行李每件 3 元。\n- 机场、码头、口岸上车另收附加费。\n- 酒店大堂和口岸都有的士站，排队上车最稳；老城区巷子窄，要走到大马路截车。\n- 下午 4–5 点交班、下雨和节假日很难打车，提前用「澳门电召的士」App 叫车。滴滴、Uber 在澳门不能用。',
    sources: [DSAT, { title: '中国澳门公共交通与服务指南（2026）', url: 'https://citiesinsider.com/country/china/macao/transportation/zh' }],
  },
  {
    id: 'bus',
    cat: '交通',
    q: '坐巴士多少钱？要买澳门通吗？',
    match: [/巴士|公交|澳门通|轻轨|车费|票价/],
    card: {
      headline: '巴士统一 6 澳门元一程；登记过的澳门通只要 3 元',
      points: [
        { icon: '💰', title: '票价', text: '现金 / 移动支付 6 澳门元；登记澳门通 3 元，快线 4 元' },
        { icon: '🪙', title: '投币', text: '投币不找零，提前准备硬币，港币按 1:1 收' },
        { icon: '🚇', title: '轻轨', text: '氹仔、路氹、横琴之间可坐轻轨，澳门通半价' },
        { icon: '📱', title: '查线路', text: '用「澳门出行」或「巴士报站」App 查实时到站' },
      ],
      warn: '澳门通要实名登记才享受 3 元优惠，未登记按 6 元扣',
    },
    text:
      '- 巴士全澳统一票价：现金或微信 / 支付宝 6 澳门元；登记过的澳门通 3 元（快线 4 元）。\n- 投币不找零，港币按 1:1 收。\n- 澳门通在 7-Eleven、OK 便利店能买，要实名登记才享受优惠价。\n- 轻轨连接氹仔、路氹、横琴和石排湾，用澳门通也是半价。\n- 查实时到站用「澳门出行」或「巴士报站」App。',
    sources: [BUS, DSAT],
  },
  {
    id: 'smoking',
    cat: '规矩',
    q: '在哪能抽烟？罚多少？',
    match: [/烟|电子烟|smok/i],
    card: {
      headline: '室内公共场所全面禁烟，违者罚款 1500 澳门元',
      points: [
        { icon: '🚭', title: '禁烟范围', text: '室内公共场所、巴士站 10 米内，电子烟同样禁止' },
        { icon: '🏨', title: '例外', text: '机场和娱乐场里获许可的吸烟室' },
        { icon: '📅', title: '2027 新规', text: '1 月 1 日起医院、学校出入口 10 米内也禁烟' },
      ],
      warn: '携带电子烟出入境自 2027 年起最高罚 1 万澳门元',
    },
    text: k.smoking.zh,
    sources: [{ title: '澳门卫生局 · 控烟', url: k.smoking.url }],
  },
  {
    id: 'emergency',
    cat: '安全',
    q: '遇到紧急情况打什么电话？',
    match: [/紧急|报警|求助|急救|丢了|被偷|诈骗|警察|999|报案/],
    card: {
      headline: '报警、火警、救护都打 999；漫游手机打 112',
      points: k.emergency.items.map((i) => ({ icon: '☎️', title: i.label.zh.replace(/（.*）/, ''), text: `${i.label.zh.match(/（(.*)）/)?.[1] ?? ''} ${i.number}`.trim() })),
    },
    text: k.emergency.items.map((i) => `- ${i.label.zh}：${i.number}`).join('\n'),
    sources: [{ title: '澳门治安警察局 / 旅游局公开信息' }],
  },
  {
    id: 'typhoon',
    cat: '安全',
    q: '遇到台风、下雨怎么办？',
    match: [/台风|风球|下雨|暴雨|天气|八号|8号/],
    card: {
      headline: '台风季约 5–10 月，出发前看气象局的热带气旋信号',
      points: [
        { icon: '🌀', title: '8 号信号', text: '户外景点、渡轮和部分公共交通可能暂停' },
        { icon: '🏨', title: '改室内', text: '换去威尼斯人、伦敦人、澳门博物馆这类室内地方' },
        { icon: '📱', title: '看信号', text: '澳门地球物理气象局官网 smg.gov.mo' },
      ],
      warn: '下雨天的士很难打，提前叫车或坐发财车',
    },
    text: k.typhoon.zh,
    sources: [{ title: '澳门地球物理气象局', url: k.typhoon.url }],
  },
  {
    id: 'docs',
    cat: '过关',
    q: '去澳门要带什么证件？',
    match: [/证件|通行证|签注|护照|回乡证|身份证|电话卡|上网|流量|漫游/],
    card: {
      headline: '内地居民带港澳通行证 + 有效签注（团队或个人旅游签注都行）',
      points: [
        { icon: '🪪', title: '内地居民', text: '港澳通行证 + 有效签注，过关前检查签注次数' },
        { icon: '🛂', title: '外籍游客', text: '护照（按国籍可能免签，出发前确认）' },
        { icon: '📱', title: '上网', text: '开通漫游或买澳门电话卡，导航、支付都要用网' },
      ],
    },
    text: '- 内地居民：港澳通行证和有效签注，过关前在 App 里确认签注还有次数。\n- 港澳居民：回乡证 / 身份证。\n- 外籍游客：护照，按国籍可能免签，出发前确认。\n- 记得开通漫游或买澳门电话卡，导航和移动支付都要用网。',
    sources: [GUIDE],
  },
  {
    id: 'money',
    cat: '花钱',
    q: '澳门用什么钱？能用微信支付宝吗？',
    match: [/钱|货币|港币|澳门元|澳币|人民币|支付宝|微信|付款|支付|换汇|现金/],
    card: {
      headline: '澳门元和港币都能用，大部分商户支持微信、支付宝',
      points: [
        { icon: '💰', title: '汇率', text: '澳门元与港币挂钩，100 港币约兑 103.2 澳门元，找零多是澳门元' },
        { icon: '📱', title: '移动支付', text: '大部分商户能用微信、支付宝；支付宝可直接给澳门通充值' },
        { icon: '🪙', title: '带点现金', text: '街边小摊、的士有时只收现金，巴士投币不找零' },
      ],
    },
    text: k.money.zh,
    sources: k.money.sources,
  },
  {
    id: 'night',
    cat: '安全',
    q: '晚上一个人出去安全吗？',
    match: [/安全|危险|治安|一个人|女生/],
    card: {
      headline: '澳门整体治安好，晚上走主街、人多的地方就安心',
      points: k.nightSafety.tips.map((t, i) => ({ icon: ['🛣️', '🍽️', '☎️'][i] ?? '🛡', title: ['走主街', '吃饭', '求助'][i] ?? '注意', text: t.zh.replace(/。$/, '') })),
      warn: '路环黑沙、竹湾一带晚上路灯少，看完日落尽量天黑前离开',
    },
    text: k.nightSafety.tips.map((t) => `- ${t.zh}`).join('\n'),
    sources: [{ title: '澳伴知识库 · 夜间安全' }],
  },
];

const norm = (s: string) => s.replace(/[\s？?！!。，,]/g, '');

/** 找最匹配的常见问题：问题文字完全一样直接命中，否则所有规则都要满足 */
export function matchFaq(question: string): Faq | undefined {
  const q = norm(question);
  const exact = FAQS.find((f) => norm(f.q) === q);
  if (exact) return exact;
  // 短问题才用规则命中，长问题多半有更具体的诉求，交给知乎直答
  if (q.length > 30) return undefined;
  return FAQS.find((f) => f.match.every((re) => re.test(question)));
}

export const faqSources = (f: Faq, now: string): Source[] =>
  f.sources.map((s) => ({ kind: s.url ? 'official' : 'knowledge', title: `澳伴整理 · ${s.title}`, url: s.url, fetchedAt: now }));
