/**
 * 澳伴团队按标签整理的推荐路线（《行程-带地图》：单人、情侣、朋友、家庭、美食、拍照）。
 * - 选了对应标签时，优先按这些路线安排景点和餐厅，并附上路线图；
 * - 连不上知乎接口时（路演现场断网等），也用这些路线来展示。
 * 每份文档的路线一 / 二 / 三分别是半岛、氹仔路氹、路环的一日线；路线图在 public/routes/。
 * 不在地点库里的店铺、景点坐标为近似值，上线前请对照地图核对。
 */
import { placeById } from './places';
import type { Island, Place } from './types';

export type CuratedSetId = 'solo' | 'couple' | 'friends' | 'kids' | 'elder' | 'oldyoung' | 'food' | 'photo';
export type PointKind = 'sight' | 'breakfast' | 'lunch' | 'dinner' | 'snack';

export interface CuratedPoint {
  name: string;
  kind: PointKind;
  /** 地点库里的 id（有的话用地点库的介绍、坐标和知乎热度） */
  placeId?: string;
  lat: number;
  lng: number;
  area: Place['area'];
  note?: string;
  /** 一天要跑几个岛时，只保留核心点 */
  core?: boolean;
  resort?: boolean;
}

export interface CuratedRoute {
  id: string;
  title: string;
  islands: Island[];
  map?: string;
  points: CuratedPoint[];
}

export interface CuratedSet {
  id: CuratedSetId;
  label: string;
  /** 半岛 / 氹仔路氹 / 路环三条一日线（家庭类每条路线是一种出游对象） */
  routes: CuratedRoute[];
  /** 文档里的出行小提示 */
  tips: string[];
}

// ───────────────────────── 点位 ─────────────────────────
type Pt = Omit<CuratedPoint, 'name' | 'kind' | 'note' | 'core'>;
/** 地点库里已有的地点 */
const lib = (id: string): Pt => {
  const p = placeById(id);
  if (!p) throw new Error(`curated: unknown place ${id}`);
  return { placeId: id, lat: p.lat, lng: p.lng, area: p.area, resort: p.kind === 'casino-resort' || undefined };
};
/** 地点库里没有的：近似坐标 */
const at = (lat: number, lng: number, area: Place['area'], resort?: boolean): Pt => ({ lat, lng, area, resort });

const X = {
  senado: lib('senado-square'),
  wongChiKei: lib('wong-chi-kei'),
  yeeShun: lib('yee-shun'),
  stDominic: lib('st-dominic'),
  ruins: lib('ruins-st-paul'),
  fortress: lib('mount-fortress'),
  ama: lib('a-ma-temple'),
  penha: lib('penha-hill'),
  grandLisboa: lib('grand-lisboa'),
  felicidade: lib('felicidade-street'),
  guia: lib('guia-lighthouse'),
  fisherman: lib('fishermans-wharf'),
  margaret: lib('margaret-egg-tart'),
  chanKwongKei: lib('chan-kwong-kei'),
  taipaHouses: lib('taipa-houses'),
  cunha: lib('cunha-street'),
  taiLeiLoi: lib('tai-lei-loi-kei'),
  mokYiKei: lib('mok-yi-kei'),
  venetian: lib('venetian'),
  parisian: lib('parisian-eiffel'),
  londoner: lib('londoner'),
  wynnPalace: lib('wynn-palace'),
  lordStows: lib('lord-stows'),
  coloane: lib('coloane-village'),
  hacSa: lib('hac-sa-beach'),
  panda: lib('giant-panda'),
  // ── 地点库里没有的（近似坐标） ──
  hengYau: at(22.1966, 113.5404, 'peninsula-center'),
  haVanMarket: at(22.1889, 113.5348, 'peninsula-south'),
  namVan: at(22.1868, 113.5388, 'peninsula-south'),
  lazaro: at(22.1986, 113.5446, 'peninsula-center'),
  timFat: at(22.1944, 113.5384, 'peninsula-center'),
  estrela: at(22.1958, 113.5478, 'peninsula-east'),
  sanZhanDeng: at(22.2037, 113.5456, 'peninsula-center'),
  ngaHeng: at(22.2035, 113.5453, 'peninsula-center'),
  wingKei: at(22.1964, 113.5399, 'peninsula-center'),
  lotus: at(22.1885, 113.5519, 'peninsula-east'),
  wynnMacau: at(22.1887, 113.5451, 'peninsula-center', true),
  science: at(22.1857, 113.5561, 'peninsula-east'),
  kunIam: at(22.1873, 113.5528, 'peninsula-east'),
  singCheong: at(22.1534, 113.5577, 'taipa'),
  dumbo: at(22.1547, 113.5566, 'taipa'),
  studioCity: at(22.1411, 113.5604, 'cotai', true),
  mgmCotai: at(22.1424, 113.5672, 'cotai', true),
  stFrancis: at(22.1162, 113.5499, 'coloane'),
  rua5Out: at(22.1177, 113.5496, 'coloane'),
  pierNoodle: at(22.1189, 113.5497, 'coloane'),
  honKee: at(22.1226, 113.5491, 'coloane'),
  laiChiVun: at(22.123, 113.5487, 'coloane'),
  cheocVan: at(22.1182, 113.5622, 'coloane'),
  faiKee: at(22.1171, 113.5503, 'coloane'),
};

/** 「附近吃饭」这类点：只借旁边景点的坐标，不当成那个景点 */
const near = (p: Pt): Pt => ({ lat: p.lat, lng: p.lng, area: p.area });
const pt = (name: string, kind: PointKind, p: Pt, note?: string, core?: boolean): CuratedPoint => ({ name, kind, ...p, note, core });
const map = (file: string) => `/routes/${file}.jpg`;

// ───────────────────────── 单人 / 情侣（同一组路线图） ─────────────────────────
const SOLO: CuratedSet = {
  id: 'solo',
  label: '单人出行',
  tips: [
    '发财车免费，公交可用澳门通或乘车码；少量葡币现金备用。',
    '很多小店分量偏大，单人优先选云吞面、牛杂、蛋挞、糖水这类分食友好的。',
    '老城区坡道多，穿舒服的鞋；路环傍晚海风大；教堂参观保持安静，留意开放时间。',
  ],
  routes: [
    {
      id: 'solo-1',
      title: '半岛世遗烟火线（第一次来、经典打卡，单人友好）',
      islands: ['peninsula'],
      map: map('solo-1'),
      points: [
        pt('议事亭前地', 'sight', X.senado, '地址：澳门新马路', true),
        pt('午餐：黄枝记（议事亭前地店）', 'lunch', X.wongChiKei, '推荐：虾籽云吞面、虾籽捞面；甜品可以去义顺牛奶公司（双皮奶、姜汁撞奶）', true),
        pt('玫瑰圣母堂', 'sight', X.stDominic, '就在隔壁，免费参观', true),
        pt('大三巴牌坊 + 恋爱巷', 'sight', X.ruins, '小吃：恒友鱼蛋（咖喱牛杂、鱼蛋）；钜记可以试吃肉干；附近还有明记牛杂', true),
        pt('大炮台 + 澳门博物馆', 'sight', X.fortress, '登高看老城'),
        pt('妈阁庙', 'sight', X.ama, '澳门最古老庙宇；附近下环街市熟食中心本地平价，牛杂、糖水'),
        pt('傍晚：主教山小堂（西望洋山）', 'sight', X.penha, '安静，看南湾湖'),
        pt('晚上：南湾湖、新葡京夜景', 'sight', X.grandLisboa),
      ],
    },
    {
      id: 'solo-2',
      title: '氹仔 + 路氹度假夜景线（喜欢酒店、拍照、吃官也街）',
      islands: ['taipa'],
      map: map('solo-2'),
      points: [
        pt('龙环葡韵住宅式博物馆', 'sight', X.taipaHouses, '氹仔海边马路，薄荷绿葡式小屋，免费；顺路嘉模圣母堂', true),
        pt('官也街', 'sight', X.cunha, '美食集中地：大利来记猪扒包、莫义记榴莲雪糕', true),
        pt('午餐：诚昌饭店（官也街）', 'lunch', X.singCheong, '招牌水蟹粥'),
        pt('威尼斯人', 'sight', X.venetian, '威尼斯人、巴黎人、伦敦人步行串联，傍晚亮灯很好看', true),
        pt('巴黎人', 'sight', X.parisian, undefined, true),
        pt('伦敦人', 'sight', X.londoner, undefined, true),
        pt('永利皇宫', 'sight', X.wynnPalace, '免费缆车、音乐喷泉', true),
        pt('晚餐：小飞象葡国餐厅', 'dinner', X.dumbo, '葡国鸡、马介休球，单人吃分量合适（门店位置以地图搜索为准）', true),
      ],
    },
    {
      id: 'solo-3',
      title: '路环治愈慢线（i 人、安静、海边，人少）',
      islands: ['coloane'],
      map: map('solo-3'),
      points: [
        pt('安德鲁饼店总店', 'snack', X.lordStows, '起点：坐公交到路环市区；招牌原味葡挞', true),
        pt('圣方济各圣堂', 'sight', X.stFrancis, '彩色教堂，电影取景', true),
        pt('十月初五马路', 'sight', X.rua5Out, '沿海散步、彩色民居', true),
        pt('午餐：路环码头面馆', 'lunch', X.pierNoodle, '鱼汤面；饭后可以去汉记手打咖啡'),
        pt('黑沙海滩', 'sight', X.hacSa, '踩沙、看海；可选：石排湾郊野公园（免费看熊猫）、荔枝碗船厂文创区'),
      ],
    },
  ],
};

const COUPLE: CuratedSet = {
  id: 'couple',
  label: '情侣出行',
  tips: [
    '发财车免费；公交可用澳门通 / 乘车码；备少量葡币现金。',
    '约会晚餐提前看营业时间，永利、巴黎人景观位最好提前规划。',
    '老城区坡道多，穿舒服的鞋；路环傍晚海风偏凉，带薄外套。',
    '贡多拉、澳门塔这类项目预算充足可以安排，很适合情侣。',
  ],
  routes: [
    {
      id: 'couple-1',
      title: '老城浪漫出片线（喜欢复古、拍照，情侣首选）',
      islands: ['peninsula'],
      map: map('solo-1'),
      points: [
        pt('议事亭前地', 'sight', X.senado, '地址：澳门新马路', true),
        pt('午餐：黄枝记（议事亭前地店）', 'lunch', X.wongChiKei, '推荐：虾籽云吞面、虾籽捞面；甜品：义顺牛奶公司双皮奶、姜汁撞奶', true),
        pt('玫瑰圣母堂', 'sight', X.stDominic, '光影温柔，很适合合影', true),
        pt('大三巴牌坊 + 恋爱巷', 'sight', X.ruins, '情侣热门打卡巷；小吃：恒友鱼蛋、钜记肉干试吃、明记牛杂', true),
        pt('大炮台 + 澳门博物馆', 'sight', X.fortress, '登高，一起看老城全景'),
        pt('妈阁庙', 'sight', X.ama, '澳门最古老庙宇，安静有氛围感'),
        pt('傍晚：主教山小堂（西望洋山）', 'sight', X.penha, '俯瞰南湾湖日落，情侣超推荐'),
        pt('晚上：南湾湖、新葡京夜景', 'sight', X.grandLisboa),
      ],
    },
    {
      id: 'couple-2',
      title: '氹仔度假约会线（灯光、缆车、精致晚餐，纪念日友好）',
      islands: ['taipa'],
      map: map('solo-2'),
      points: [
        pt('龙环葡韵住宅式博物馆', 'sight', X.taipaHouses, '薄荷绿葡式小屋，超好拍；顺路嘉模圣母堂', true),
        pt('官也街', 'sight', X.cunha, '大利来记猪扒包；莫义记榴莲雪糕、木糠布甸', true),
        pt('午餐：诚昌饭店（官也街）', 'lunch', X.singCheong, '水蟹粥'),
        pt('威尼斯人', 'sight', X.venetian, '贡多拉游船，情侣加分', true),
        pt('巴黎人铁塔', 'sight', X.parisian, '傍晚亮灯', true),
        pt('伦敦人', 'sight', X.londoner, undefined, true),
        pt('永利皇宫', 'sight', X.wynnPalace, '免费缆车、音乐喷泉', true),
        pt('晚餐：小飞象葡国餐厅', 'dinner', X.dumbo, '葡国鸡、马介休球，二人食合适（门店位置以地图搜索为准）', true),
      ],
    },
    {
      id: 'couple-3',
      title: '路环海边治愈线（人少、安静、海边散步）',
      islands: ['coloane'],
      map: map('solo-3'),
      points: [
        pt('安德鲁饼店总店', 'snack', X.lordStows, '起点：坐公交到路环市区；招牌原味葡挞', true),
        pt('圣方济各圣堂', 'sight', X.stFrancis, '彩色教堂，很多影视剧取景', true),
        pt('十月初五马路', 'sight', X.rua5Out, '沿海散步、彩色民居，牵手看海', true),
        pt('午餐：路环码头面馆', 'lunch', X.pierNoodle, '鱼汤面；汉记手打咖啡'),
        pt('黑沙海滩', 'sight', X.hacSa, '踩沙、看日落；可选：石排湾郊野公园（熊猫馆）、荔枝碗船厂文创区'),
      ],
    },
  ],
};

// ───────────────────────── 朋友 ─────────────────────────
const FRIENDS: CuratedSet = {
  id: 'friends',
  label: '朋友出行',
  tips: [
    '发财车免费，公交乘车码可用；多人拼吃，能一次尝更多美食。',
    '景点集中区域人多，可以错峰拍照；新濠影汇摩天轮、贡多拉适合朋友一起体验。',
    '夜宵选择多，官也街、氹仔商圈、新马路都有茶餐厅、糖水铺。',
  ],
  routes: [
    {
      id: 'friends-1',
      title: '老城逛吃拍照线（好友打卡、探店、拍合照首选）',
      islands: ['peninsula'],
      map: map('friends-1'),
      points: [
        pt('议事亭前地', 'sight', X.senado, '地址：澳门新马路', true),
        pt('午餐：黄枝记（议事亭前地店）', 'lunch', X.wongChiKei, '虾籽云吞面、捞面；也可以去福隆新街的添发碗仔翅', true),
        pt('玫瑰圣母堂', 'sight', X.stDominic, '光影好看，适合集体合影', true),
        pt('大三巴牌坊 + 恋爱巷', 'sight', X.ruins, '小吃：恒友（咖喱牛杂、鱼蛋）、荣记豆腐花、钜记肉干试吃', true),
        pt('疯堂斜巷', 'sight', X.lazaro, '彩色葡式墙面，小众出片', true),
        pt('东望洋灯塔', 'sight', X.guia, '登高俯瞰全城，人相对少'),
        pt('傍晚：主教山小堂、南湾湖', 'sight', X.penha),
        pt('晚上：渔人码头', 'sight', X.fisherman, '海边散步'),
      ],
    },
    {
      id: 'friends-2',
      title: '氹仔度假区潮流玩乐线（爱拍照、看灯光、聚餐）',
      islands: ['taipa'],
      map: map('friends-2'),
      points: [
        pt('龙环葡韵住宅式博物馆', 'sight', X.taipaHouses, '薄荷绿小屋；顺路嘉模圣母堂', true),
        pt('官也街', 'sight', X.cunha, '大利来记猪扒包；莫义记榴莲雪糕、木糠布甸', true),
        pt('午餐：诚昌饭店（官也街）', 'lunch', X.singCheong, '水蟹粥'),
        pt('威尼斯人', 'sight', X.venetian, '傍晚亮灯，氛围感强，可以一起打卡', true),
        pt('巴黎人铁塔', 'sight', X.parisian, undefined, true),
        pt('伦敦人', 'sight', X.londoner, undefined, true),
        pt('新濠影汇（八字摩天轮，可选）', 'sight', X.studioCity),
        pt('永利皇宫', 'sight', X.wynnPalace, '免费缆车、音乐喷泉', true),
        pt('晚餐：小飞象葡国餐厅', 'dinner', X.dumbo, '葡国鸡、马介休球，适合多人分食（门店位置以地图搜索为准）', true),
      ],
    },
    {
      id: 'friends-3',
      title: '路环文艺海边线（安静、松弛、看海）',
      islands: ['coloane'],
      map: map('friends-3'),
      points: [
        pt('安德鲁饼店总店', 'snack', X.lordStows, '起点：坐公交到路环市区；招牌原味葡挞', true),
        pt('圣方济各圣堂', 'sight', X.stFrancis, '彩色教堂，很出片', true),
        pt('十月初五马路', 'sight', X.rua5Out, '沿海散步、彩色民居', true),
        pt('午餐：路环码头面馆', 'lunch', X.pierNoodle, '鱼汤面；汉记手打咖啡'),
        pt('黑沙海滩', 'sight', X.hacSa, '踩沙、等日落、合照；可选：荔枝碗船厂文创区、竹湾海滩'),
      ],
    },
  ],
};

// ───────────────────────── 家庭 ─────────────────────────
const FAMILY_TIPS = [
  '优先横琴口岸过关，人流更少，推车、轮椅友好；发财车免费，轻轨、公交支持乘车码。',
  '带老人：避开大三巴长台阶陡坡，优先粤菜、软烂口味，预留大量休息时间。',
  '带小孩：优先室内场馆、公园、沙滩，小吃注意甜度，常备水；很多场馆长者、儿童有优惠。',
];

const KIDS: CuratedSet = {
  id: 'kids',
  label: '家庭出行 · 带小孩',
  tips: FAMILY_TIPS,
  routes: [
    {
      id: 'kids-1',
      title: '亲子轻松线（节奏慢、可放电）',
      islands: ['peninsula', 'taipa', 'coloane'],
      map: map('family-1'),
      points: [
        pt('澳门科学馆', 'sight', X.science, '地址：孙逸仙大马路', true),
        pt('午餐：旁边商圈粤菜茶餐厅', 'lunch', X.science, '推荐虾饺、蒸蛋、粥，清淡适合小朋友'),
        pt('观音像海滨休憩区', 'sight', X.kunIam, '平地、儿童游乐区，看海吹风'),
        pt('龙环葡韵住宅式博物馆', 'sight', X.taipaHouses, '彩色葡式小屋；顺路嘉模圣母堂', true),
        pt('小吃：官也街', 'snack', X.cunha, '莫义记木糠布甸、安德鲁葡挞；大利来记猪扒包（分着吃）'),
        pt('石排湾郊野公园', 'sight', X.panda, '看大熊猫、小动物', true),
        pt('傍晚：永利皇宫', 'sight', X.wynnPalace, '免费缆车、音乐喷泉，小朋友很喜欢', true),
      ],
    },
  ],
};

const ELDER: CuratedSet = {
  id: 'elder',
  label: '家庭出行 · 带老人',
  tips: FAMILY_TIPS,
  routes: [
    {
      id: 'elder-1',
      title: '带老人慢游线（少爬坡、平地多、休息点充足）',
      islands: ['peninsula', 'taipa'],
      map: map('family-2'),
      points: [
        pt('金莲花广场', 'sight', X.lotus, '新口岸，平地打卡，长辈喜爱', true),
        pt('午餐：附近粤菜馆', 'lunch', X.lotus, '老火靓汤、清蒸鱼、点心，软烂不刺激'),
        pt('永利澳门', 'sight', X.wynnMacau, '发财树表演，室内恒温，座椅多，不用暴晒', true),
        pt('妈阁庙', 'sight', X.ama, '入口平缓，澳门历史地标，长辈祈福打卡'),
        pt('南湾湖环湖步道', 'sight', X.namVan, '平坦、树荫多，慢慢散步休息'),
        pt('氹仔度假区（威尼斯人、伦敦人）', 'sight', X.venetian, '室内连通，平地逛，随时喝茶休息', true),
        pt('晚餐：品粤轩粤菜', 'dinner', near(X.londoner), '清淡粤菜、烧腊（门店位置以地图搜索为准）'),
      ],
    },
  ],
};

const OLDYOUNG: CuratedSet = {
  id: 'oldyoung',
  label: '家庭出行 · 老人 + 小孩',
  tips: FAMILY_TIPS,
  routes: [
    {
      id: 'oldyoung-1',
      title: '老少同行线（低强度，老少友好）',
      islands: ['coloane', 'taipa'],
      map: map('family-3'),
      points: [
        pt('石排湾郊野公园', 'sight', X.panda, '小孩看熊猫、小动物；老人林荫慢行，座椅充足', true),
        pt('午餐：路环码头面馆', 'lunch', X.pierNoodle, '清汤牛腩面、鱼汤面，老少适配'),
        pt('路环市区 · 圣方济各圣堂 · 十月初五马路', 'sight', X.coloane, '平缓沿海路，人少安静；甜品：安德鲁饼店总店原味葡挞', true),
        pt('龙环葡韵 + 官也街', 'sight', X.taipaHouses, '浅打卡，不扎堆久等', true),
        pt('美狮美高梅', 'sight', X.mgmCotai, '空中海洋秀，室内凉快，小孩爱看，老人轻松坐着看'),
        pt('傍晚：永利皇宫缆车 + 喷泉', 'sight', X.wynnPalace, '看完返程', true),
      ],
    },
  ],
};

/** 家庭两天一夜（老人 + 小孩）：第一天半岛平缓人文，第二天路环 + 氹仔 */
export const OLDYOUNG_TWO_DAYS: CuratedRoute[] = [
  {
    id: 'oldyoung-d1',
    title: '两天一夜 · Day1 半岛平缓人文',
    islands: ['peninsula'],
    points: [
      pt('妈阁庙', 'sight', X.ama, '入口平缓', true),
      pt('南湾湖步道', 'sight', X.namVan, '平坦、树荫多', true),
      pt('金莲花广场', 'sight', X.lotus, undefined, true),
      pt('午餐：新马路粤式茶点', 'lunch', near(X.senado)),
      pt('永利澳门（发财树）', 'sight', X.wynnMacau, '累了随时回酒店休息', true),
      pt('晚上：渔人码头海边散步', 'sight', X.fisherman),
      pt('晚餐：粤菜', 'dinner', near(X.fisherman), '住宿建议：氹仔度假区（配套全、电梯多、餐厅选择多）'),
    ],
  },
  {
    id: 'oldyoung-d2',
    title: '两天一夜 · Day2 路环 + 氹仔遛娃休闲',
    islands: ['coloane', 'taipa'],
    map: map('family-3'),
    points: [
      pt('石排湾郊野公园', 'sight', X.panda, undefined, true),
      pt('午餐：路环简餐', 'lunch', X.pierNoodle),
      pt('龙环葡韵', 'sight', X.taipaHouses, undefined, true),
      pt('官也街浅逛', 'sight', X.cunha),
      pt('傍晚：永利皇宫缆车', 'sight', X.wynnPalace, '之后过关返程', true),
    ],
  },
];

// ───────────────────────── 美食 ─────────────────────────
const FOOD: CuratedSet = {
  id: 'food',
  label: '美食',
  tips: [
    '老店很多只收少量现金，提前换一点葡币；错峰避开饭点大排队。',
    '分量偏大，可以分着尝，多刷几家。',
    '留意休息时间（如最香饼家周三休、辉记周六休），避免跑空。',
  ],
  routes: [
    {
      id: 'food-1',
      title: '半岛老字号地道逛吃线（本土老店、街头小吃为主）',
      islands: ['peninsula'],
      map: map('food-1'),
      points: [
        pt('三盏灯街区', 'sight', X.sanZhanDeng, '地址：花王堂区新桥'),
        pt('早餐：雅馨缅甸餐厅', 'breakfast', X.ngaHeng, '鱼汤粉；隔壁成群小食店椰汁鸡面'),
        pt('新马路 / 福隆新街', 'sight', X.felicidade, undefined, true),
        pt('午餐：陈光记烧腊', 'lunch', X.chanKwongKei, '黑椒烧鸭配濑粉', true),
        pt('添发碗仔翅', 'snack', X.timFat, '碗仔翅'),
        pt('义顺牛奶公司', 'snack', X.yeeShun, '双皮奶、姜汁撞奶'),
        pt('大三巴周边', 'sight', X.ruins, '恒友咖喱牛杂、鱼蛋；荣记豆腐花；玛嘉烈蛋挞', true),
        pt('晚餐：下环街市熟食中心', 'dinner', X.haVanMarket, '牛杂、红豆饼、糖水，本地人平价食堂'),
      ],
    },
    {
      id: 'food-2',
      title: '氹仔官也街美食集中线（甜品、小吃、水蟹粥）',
      islands: ['taipa'],
      map: map('food-2'),
      points: [
        pt('官也街', 'sight', X.cunha, '起点：发财车直达威尼斯人，再走过去', true),
        pt('午餐：诚昌饭店', 'lunch', X.singCheong, '水蟹粥', true),
        pt('大利来记', 'snack', X.taiLeiLoi, '猪扒包 + 冻柠茶', true),
        pt('莫义记', 'snack', X.mokYiKei, '榴莲雪糕、木糠布甸；附近还有泽贤记鸡蛋仔、老 Day 牛杂、安德鲁官也街分店'),
        pt('晚餐（可选）：小飞象葡国餐厅', 'dinner', X.dumbo, '葡国鸡、马介休球（门店位置以地图搜索为准）'),
        pt('傍晚：威尼斯人', 'sight', X.venetian, '顺路打卡，以吃为主', true),
        pt('伦敦人', 'sight', X.londoner, undefined, true),
      ],
    },
    {
      id: 'food-3',
      title: '路环慢食小众美食线（人少、老店、海边下午茶）',
      islands: ['coloane'],
      map: map('food-3'),
      points: [
        pt('安德鲁饼店总店', 'snack', X.lordStows, '起点：坐公交到路环市区；招牌原味葡挞', true),
        pt('午餐：路环码头面馆', 'lunch', X.pierNoodle, '鱼汤面、墨鱼扒捞面', true),
        pt('汉记手打咖啡', 'snack', X.honKee, '手打咖啡', true),
        pt('辉记美食', 'snack', X.faiKee, '本地茶餐厅简餐（周六休息）'),
        pt('竹湾 / 黑沙海滩', 'sight', X.hacSa, '附近可以安排海鲜简餐'),
      ],
    },
  ],
};

// ───────────────────────── 拍照 ─────────────────────────
const PHOTO: CuratedSet = {
  id: 'photo',
  label: '拍照',
  tips: [
    '早上 9–11 点光线柔和，避开人流；下午 1–5 点适合路环徒步，刚好蹲日落；夜景天黑后半小时效果最好。',
    '带长焦、充电宝；穿搭简约纯色，适配复古、海边、欧式场景；海边风大备薄外套。',
    '热门机位错峰；教堂内部拍照留意是否允许、保持安静。',
  ],
  routes: [
    {
      id: 'photo-1',
      title: '半岛复古胶片线（老葡式建筑、街巷人文，上午光线绝佳）',
      islands: ['peninsula'],
      map: map('photo-1'),
      points: [
        pt('疯堂斜巷', 'sight', X.lazaro, '地址：疯堂新街', true),
        pt('午餐：玛嘉烈蛋挞、义顺牛奶公司', 'lunch', X.margaret, '葡挞、双皮奶'),
        pt('东望洋新街（国家地理同款机位）', 'sight', X.estrela, '长焦拍新葡京 + 老街', true),
        pt('东望洋灯塔', 'sight', X.guia, '半岛制高点，灯塔、教堂 + 城市全景'),
        pt('议事亭前地 + 玫瑰圣母堂', 'sight', X.senado, '教堂柔光、广场葡式地砖', true),
        pt('大三巴牌坊 + 恋爱巷', 'sight', X.ruins, '巷内仰拍很有氛围感', true),
        pt('主教山小堂（西望洋山）', 'sight', X.penha, '俯瞰南湾湖、澳门塔，日落机位'),
        pt('渔人码头', 'sight', X.fisherman, '欧式建筑，海边落日'),
      ],
    },
    {
      id: 'photo-2',
      title: '氹仔度假区夜景时尚线（欧式度假风、灯光大片）',
      islands: ['taipa'],
      map: map('photo-2'),
      points: [
        pt('龙环葡韵住宅式博物馆', 'sight', X.taipaHouses, '薄荷绿葡式小屋，清新色调；顺路嘉模圣母堂（黄色教堂）；补给：莫义记木糠布甸、安德鲁葡挞', true),
        pt('官也街', 'sight', X.cunha, '彩色街巷、澳门大字墙打卡'),
        pt('威尼斯人', 'sight', X.venetian, '水城贡多拉、室内欧式长廊', true),
        pt('伦敦人', 'sight', X.londoner, '大本钟、红色电话亭、水池倒影机位', true),
        pt('巴黎人花园', 'sight', X.parisian, '铁塔合影，傍晚发丝光', true),
        pt('永利皇宫', 'sight', X.wynnPalace, '缆车、音乐喷泉夜景', true),
        pt('晚餐：简餐茶餐厅', 'dinner', near(X.wynnPalace), '快速吃完拍夜景'),
      ],
    },
    {
      id: 'photo-3',
      title: '路环海边治愈文艺线（人少、干净海边、电影感）',
      islands: ['coloane'],
      map: map('photo-3'),
      points: [
        pt('安德鲁饼店总店', 'snack', X.lordStows, '起点：坐公交到路环市区；原味葡挞', true),
        pt('圣方济各圣堂', 'sight', X.stFrancis, '黄色小教堂，很多影视剧取景', true),
        pt('十月初五马路', 'sight', X.rua5Out, '沿海彩色民居、海边步道', true),
        pt('午餐：路环码头面馆', 'lunch', X.pierNoodle, '鱼汤面'),
        pt('荔枝碗船厂片区', 'sight', X.laiChiVun, '文创旧船厂，工业清新风', true),
        pt('竹湾海滩 / 黑沙海滩', 'sight', X.cheocVan, '黑沙滩、海边礁石，海边日落'),
      ],
    },
  ],
};

export const CURATED_SETS: Record<CuratedSetId, CuratedSet> = {
  solo: SOLO,
  couple: COUPLE,
  friends: FRIENDS,
  kids: KIDS,
  elder: ELDER,
  oldyoung: OLDYOUNG,
  food: FOOD,
  photo: PHOTO,
};

export const CURATED_SOURCE = (label: string) => `澳伴推荐路线 · ${label}（团队整理）`;

/**
 * 每张路线图实际画的是哪条路线（按图上的顺序列出地点：有地点库 id 用 id，没有用名字）。
 * 情侣线借用单人线的图、两天一夜借用老少同行线的图，所以要以「图本身」为准判断是否完全一致。
 */
export const MAP_STOPS: Record<string, string[]> = (() => {
  const out: Record<string, string[]> = {};
  for (const set of [SOLO, FRIENDS, KIDS, ELDER, OLDYOUNG, FOOD, PHOTO]) for (const r of set.routes) if (r.map && !out[r.map]) out[r.map] = r.points.map((p) => p.placeId ?? p.name);
  return out;
})();
