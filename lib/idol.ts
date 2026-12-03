/**
 * 追星标签下的内容：明星同款路线、同款店铺、同款景点。
 * 内容来自团队整理的《澳门追星打卡攻略》PDF；坐标为近似值，上线前请对照地图核对。
 * 可信度标记沿用 PDF 原文：官方实锤 / 演唱会实锤 / 网传同款 / 顺路。
 */
import type { Place } from './types';

export type IdolGroup = 'kpop' | 'cpop';
type L = { zh: string; en: string };

export interface IdolPoint {
  name: string;
  /** 位置 / 说明 */
  where?: string;
  note?: string;
  /** 搜图关键词 */
  kw?: string;
  badge?: string;
  lat: number;
  lng: number;
  area: Place['area'];
  resort?: boolean;
  /** 只是路过、接驳（不算打卡点） */
  pass?: boolean;
}

export interface IdolRoute {
  id: string;
  group: IdolGroup;
  star: string;
  title: string;
  /** 一句话：起终点、交通方式 */
  summary: string;
  /** 路线覆盖的区域（用来按「游玩地点」筛选） */
  islands: ('peninsula' | 'taipa' | 'coloane')[];
  points: IdolPoint[];
  /** PDF 里规划好的路线地图 */
  map?: string;
  tips?: string[];
}

// ───────────────────── 常用点位（坐标近似） ─────────────────────
const P = {
  londoner: { lat: 22.1449, lng: 113.5652, area: 'cotai', resort: true },
  bigBen: { lat: 22.1453, lng: 113.5644, area: 'cotai', resort: true },
  londonerHall: { lat: 22.1446, lng: 113.5648, area: 'cotai', resort: true },
  galaxy: { lat: 22.1486, lng: 113.5538, area: 'cotai', resort: true },
  galaxyArena: { lat: 22.1463, lng: 113.5523, area: 'cotai', resort: true },
  venetian: { lat: 22.1475, lng: 113.56, area: 'cotai', resort: true },
  venetianBridge: { lat: 22.1461, lng: 113.5627, area: 'cotai', resort: true },
  parisian: { lat: 22.1446, lng: 113.5627, area: 'cotai', resort: true },
  lisboaPalace: { lat: 22.1402, lng: 113.5763, area: 'cotai', resort: true },
  wynnPalace: { lat: 22.1437, lng: 113.5718, area: 'cotai', resort: true },
  studioCity: { lat: 22.1411, lng: 113.5604, area: 'cotai', resort: true },
  cotaiEast: { lat: 22.1431, lng: 113.5689, area: 'cotai' },
  cunha: { lat: 22.1532, lng: 113.5578, area: 'taipa' },
  taipaHouses: { lat: 22.1525, lng: 113.5595, area: 'taipa' },
  carmoSlope: { lat: 22.1537, lng: 113.5591, area: 'taipa' },
  senado: { lat: 22.1935, lng: 113.5394, area: 'peninsula-center' },
  roquete: { lat: 22.1929, lng: 113.5391, area: 'peninsula-center' },
  stDominic: { lat: 22.195, lng: 113.5403, area: 'peninsula-center' },
  ruins: { lat: 22.1975, lng: 113.5409, area: 'peninsula-center' },
  lazaro: { lat: 22.1986, lng: 113.5446, area: 'peninsula-center' },
  felicidade: { lat: 22.195, lng: 113.538, area: 'peninsula-center' },
  grandLisboa: { lat: 22.1913, lng: 113.5432, area: 'peninsula-center', resort: true },
  wynnMacau: { lat: 22.1887, lng: 113.5451, area: 'peninsula-center', resort: true },
  macauTower: { lat: 22.1797, lng: 113.5363, area: 'peninsula-south' },
  guia: { lat: 22.1965, lng: 113.5497, area: 'peninsula-east' },
  borderGate: { lat: 22.2153, lng: 113.5497, area: 'peninsula-center' },
  coloane: { lat: 22.117, lng: 113.5503, area: 'coloane' },
} satisfies Record<string, Omit<IdolPoint, 'name'>>;

/** 在某个点位附近微调一点，避免路线示意图上的图钉完全重叠 */
const near = (p: Omit<IdolPoint, 'name'>, dLat: number, dLng: number) => ({ ...p, lat: p.lat + dLat, lng: p.lng + dLng });

export const IDOL_ROUTES: IdolRoute[] = [
  // ───────────────────────── 内娱 ─────────────────────────
  {
    id: 'xiaozhan-londoner',
    group: 'cpop',
    star: '肖战',
    title: '肖战｜伦敦人闭环线',
    summary: '起点、终点都是澳门伦敦人酒店；路氹一带步行加打车，顺路去官也街补给',
    islands: ['taipa'],
    map: '/idol/xiaozhan-londoner.jpg',
    points: [
      { ...P.bigBen, name: '伦敦人大本钟外景机位', where: '伦敦人酒店大堂右侧，钟楼正前方路面', note: '网传肖战在这里拍摄出圈照片；空景就是大本钟 + 酒店主楼，英伦钟楼背景', kw: '澳门伦敦人大本钟正面', badge: '粉丝热门同款' },
      { ...P.londonerHall, name: '伦敦人英伦长廊（中庭罗马柱长廊）', where: '大本钟旁边的中庭通道，带水晶灯的罗马柱走廊', note: '网传肖战走过的长廊，氛围感走廊机位', kw: '澳门伦敦人英伦长廊', badge: '网传同款' },
      { ...P.galaxy, name: '银河度假区 TOD\'S 精品店', where: '澳门银河时尚汇，TOD\'S 门店内和门店入口', note: '2025.11.27 肖战出席开业剪彩，官方新闻可核验', kw: '澳门银河 TOD\'S 精品店', badge: '公开活动实锤' },
      { ...P.cunha, name: '官也街', note: '顺路休整、美食打卡；没有肖战实锤路透，只做顺路补给', badge: '顺路' },
      { ...P.venetianBridge, name: '威尼斯人、巴黎人步行通道', note: '连通路段，过渡路段', pass: true },
      { ...near(P.londoner, -0.0003, 0.0004), name: '返回伦敦人（闭环）', pass: true },
    ],
  },
  {
    id: 'zhaolusi-lisboa-palace',
    group: 'cpop',
    star: '赵露思',
    title: '赵露思｜澳门同款闭环路线',
    summary: '起点、终点是上葡京·范思哲酒店（官方官宣大片点位，可信度最高）',
    islands: ['taipa'],
    map: '/idol/zhaolusi-lisboa-palace.jpg',
    points: [
      { ...P.lisboaPalace, name: '范思哲酒店泳池 + 绿茵胜境花园', where: '上葡京范思哲酒店公区泳池、三楼空中花园', note: '上葡京官方微博发布赵露思假日大片拍摄地；意式巴洛克花园泳池机位', kw: '澳门上葡京范思哲酒店泳池、绿茵胜境花园', badge: '官方实锤' },
      { ...near(P.lisboaPalace, 0.0003, -0.0004), name: '当奥丰素 1890 餐厅', where: '范思哲酒店内餐厅', note: '同组官方大片用餐取景地，复古华丽餐桌机位', kw: '澳门上葡京 当奥丰素 1890 餐厅', badge: '官方实锤' },
      { ...P.galaxyArena, name: '银河综艺馆和钻石大堂', where: '澳门银河度假区', note: '赵露思澳门演唱会举办场地，银河官方推送打卡点；钻石秀打卡点', kw: '澳门银河钻石大堂、金光综艺馆外景', badge: '演唱会实锤' },
      { ...P.taipaHouses, name: '官也街 · 龙环葡韵', where: '氹仔官也街、嘉模堂区', note: '演唱会期间粉丝应援聚集地，葡式彩色小巷；澳门小吃补给点', kw: '澳门官也街彩色小巷、龙环葡韵住宅式博物馆', badge: '应援打卡点' },
      { ...P.parisian, name: '巴黎人铁塔 7 楼爱情锁桥', where: '巴黎人铁塔观景台', note: '追星攻略流传同款机位，网传赵露思同款铁塔浪漫机位', kw: '澳门巴黎人爱情锁桥空景', badge: '粉丝流传同款' },
      { ...near(P.lisboaPalace, -0.0003, 0.0003), name: '返回上葡京范思哲酒店（闭环）', pass: true },
    ],
  },
  {
    id: 'bufeng-film',
    group: 'cpop',
    star: '《捕风追影》',
    title: '《捕风追影》澳门电影取景地打卡路线',
    summary: '一日动线：上午半岛 → 中午氹仔中转 → 下午路环漫步，电影同款取景 citywalk',
    islands: ['peninsula', 'taipa', 'coloane'],
    points: [
      { lat: 22.1962, lng: 113.5384, area: 'peninsula-center', name: '英记饼家（草堆街店）', note: '上午从半岛老城出发' },
      { ...P.lazaro, name: '疯堂斜巷' },
      { ...P.guia, name: '东望洋灯塔', note: '要爬坡，带老人可以跳过' },
      { ...P.macauTower, name: '澳门旅游塔' },
      { ...P.wynnMacau, name: '永利澳门（发财树）' },
      { ...P.wynnPalace, name: '永利皇宫', note: '中午氹仔中转' },
      { ...P.cotaiEast, name: '路氹东轻轨站', pass: true },
      { lat: 22.1166, lng: 113.5507, area: 'coloane', name: '张林记咖啡', note: '下午路环漫步' },
      { lat: 22.1162, lng: 113.5499, area: 'coloane', name: '圣方济各圣堂' },
      { lat: 22.1168, lng: 113.5501, area: 'coloane', name: '陈胜记' },
      { lat: 22.1171, lng: 113.5506, area: 'coloane', name: '路环图书馆' },
      { lat: 22.1178, lng: 113.5509, area: 'coloane', name: '屠场前地' },
      { lat: 22.1175, lng: 113.5497, area: 'coloane', name: '十月初五马路' },
      { lat: 22.1184, lng: 113.5506, area: 'coloane', name: '路环卫生站' },
      { lat: 22.1188, lng: 113.5503, area: 'coloane', name: '路环三圣宫' },
      { lat: 22.1192, lng: 113.5496, area: 'coloane', name: '路环码头', note: '电影同款取景 citywalk 终点' },
    ],
  },
  {
    id: 'running-man',
    group: 'cpop',
    star: '《奔跑吧》',
    title: '奔跑吧澳门同款打卡攻略',
    summary: '大三巴 → 福隆新街 → 佑汉街市公园 → 新葡京 → 伦敦人 → 巴黎人 → 银河天浪淘园 → 官也街 → 威尼斯人，顺路不绕弯',
    islands: ['peninsula', 'taipa'],
    tips: ['美食清单：喜临门面家（虾子面）、黄枝记（云吞面、香煎蚝仔饼）、德丰美食咖啡（鸡脚菜）、洪馨椰子（椰子雪糕）'],
    points: [
      { ...P.ruins, name: '大三巴牌坊', note: '《奔跑吧 13》录制街区、世遗地标；老城起点，节目闯关取景片区', kw: '澳门大三巴牌坊空景', badge: '录制地' },
      { ...P.felicidade, name: '福隆新街', note: '跑男官方录制街区，老街美食挑战录制地', kw: '澳门福隆新街空景', badge: '录制地' },
      { lat: 22.2079, lng: 113.5483, area: 'peninsula-center', name: '佑汉街市公园', note: '跑男官方录制点，社区趣味任务录制场地', kw: '澳门佑汉街市公园', badge: '录制地' },
      { ...P.grandLisboa, name: '新葡京', note: '澳门经典地标打卡机位', kw: '澳门新葡京外景' },
      { ...P.bigBen, name: '澳门伦敦人', note: '跑男外景打卡，综艺热门外景', kw: '澳门伦敦人大本钟' },
      { ...P.parisian, name: '澳门巴黎人', note: '铁塔、贡多拉片区，浪漫打卡机位', kw: '澳门巴黎人铁塔空景' },
      { ...near(P.galaxy, -0.0008, -0.0006), name: '银河度假区 · 天浪淘园', note: '漂流鸭比赛录制场地，当期全员都在这里录制', kw: '澳门银河天浪淘园', badge: '录制地' },
      { ...P.cunha, name: '官也街', note: '跑男美食打卡，小吃集中打卡区', kw: '澳门官也街彩色小巷' },
      { ...P.venetian, name: '威尼斯人 · 大运河', note: '室内水城，综艺常取景', kw: '澳门威尼斯人大运河' },
    ],
  },
  {
    id: 'huangzihongfan',
    group: 'cpop',
    star: '黄子弘凡',
    title: '黄子弘凡｜澳门同款打卡路线',
    summary: '半岛片区 → 氹仔片区 → 路环片区，按片区顺路走',
    islands: ['peninsula', 'taipa', 'coloane'],
    points: [
      { lat: 22.2011, lng: 113.5459, area: 'peninsula-center', name: '卢廉若公园', note: '园内红亭子，不大好找，IFN 花絮取景' },
      { lat: 22.1972, lng: 113.5467, area: 'peninsula-center', name: '厚望街', note: '可搜鸿基地产行或澳门中央图书馆，地图有偏差，建议边走边确认' },
      { lat: 22.1942, lng: 113.5386, area: 'peninsula-center', name: '得成按典当业展示馆和福隆新街', note: '同款小吃：荣仔小吃龙虾丸、红肠、蟹柳' },
      { ...near(P.cunha, 0.0004, 0.0002), name: '官也街 · 梳打冰室', note: '这一组照片取景就在店铺附近' },
      { lat: 22.1529, lng: 113.5584, area: 'taipa', name: '3345 咖啡馆', note: 'IFN 花絮取景' },
      { ...P.carmoSlope, name: '嘉模斜巷', note: '搜施督宪正街，沿中间阶梯上去' },
      { ...P.venetianBridge, name: '威尼斯人与伦敦人之间天桥', note: '先导航大致位置，再找上天桥的入口' },
      { ...P.studioCity, name: '新濠影汇八字摩天轮', note: '营业时间 14:00–20:00，每周二、周三休息' },
      { ...P.galaxy, name: '银河酒店', note: '部分画面在酒店内部、去往综艺馆路上，内部点位不好进入' },
      { lat: 22.1176, lng: 113.5509, area: 'coloane', name: '安德鲁饼店（路环总店）', note: '周边聚集多个打卡点' },
      { lat: 22.1172, lng: 113.5513, area: 'coloane', name: '七彩大排档', note: '黄子弘凡同款菜单打卡地' },
      { lat: 22.1176, lng: 113.5627, area: 'coloane', name: '竹湾豪园', note: '位置偏，参考详细攻略路线' },
    ],
  },

  // ───────────────────────── 韩娱 ─────────────────────────
  {
    id: 'jeonghan-heritage',
    group: 'kpop',
    star: '尹净汉（SEVENTEEN）',
    title: '尹净汉（SEVENTEEN）｜半岛世遗闭环路线',
    summary: '起点、终点关闸（拱北口岸）；点位来源为公开 ins、粉丝路透整理；全程步行 + 发财车，顺路不折返',
    islands: ['peninsula'],
    points: [
      { ...P.borderGate, name: '关闸（拱北口岸）出发', pass: true },
      { ...P.senado, name: '议事亭前地广场（喷水池）', where: '新马路喷水池主广场', note: '流传的净汉拍照机位，波浪碎石路 + 复古欧式骑楼；澳门世遗起点', kw: '澳门议事亭前地广场空景', badge: '网传 ins 同款' },
      { ...P.roquete, name: '罗结地巷（绿房子、蓝色壁画巷）', where: '议事亭前地附近小巷，Subway 对面', note: '克拉攻略里净汉出圈巷拍点位，小众文艺街巷', kw: '澳门罗结地巷蓝色壁画', badge: '网传同款' },
      { ...P.stDominic, name: '玫瑰圣母堂（板樟堂）', where: '议事亭前地往大三巴步行途中', note: '同片区打卡动线，巴洛克教堂', kw: '澳门玫瑰圣母堂外景', badge: '顺路世遗' },
      { ...P.ruins, name: '大三巴牌坊', where: '大三巴斜巷', note: '同次人澳门打卡片区，老城地标', kw: '澳门大三巴牌坊空景', badge: '片区同款' },
      { ...P.lazaro, name: '疯堂斜巷（望德堂彩色街巷）', where: '大三巴后方望德堂区', note: '网传净汉 / 成员打卡的彩色葡式斜坡街巷', kw: '澳门疯堂斜巷空景', badge: '网传同款' },
      { ...near(P.borderGate, -0.0004, 0.0003), name: '搭乘发财车返回关闸口岸（闭环）', pass: true },
    ],
  },
  {
    id: 'seventeen-peninsula',
    group: 'kpop',
    star: 'SEVENTEEN',
    title: 'SEVENTEEN 克拉打卡｜半岛线',
    summary: '大三巴片区 → 疯堂斜巷 → 望德堂 → 议事亭前地 → 永利澳门',
    islands: ['peninsula'],
    tips: ['189 同款麦当劳：贾伯乐提督街店', '净汉偶遇地点：卖草地街、大堂街', '秀秀同款：葡文书局（永顺阁店）、仁慈堂', '窝努机位：万胜大厦（南湾大马路 622 号）、恒生银行（新马路 61 号永光广场）'],
    points: [
      { ...P.ruins, name: '大三巴片区', note: '俊尼 vlog 同款：大三巴牌坊、大炮台、澳门博物馆、广场猪扒包' },
      { ...P.lazaro, name: '疯堂斜巷', note: '小八同款' },
      { lat: 22.1992, lng: 113.5441, area: 'peninsula-center', name: '望德堂区（美珊枝街 9-B）', note: '189 出片地' },
      { ...P.senado, name: '议事亭前地 · 罗结地巷', note: '哈尼同款：议事亭前广场、罗结地巷（赛百味对面）' },
      { ...P.wynnMacau, name: '永利澳门' },
    ],
  },
  {
    id: 'seventeen-taipa',
    group: 'kpop',
    star: 'SEVENTEEN',
    title: 'SEVENTEEN 克拉打卡｜氹仔线',
    summary: '嘉模斜巷 → Dino 汉堡 → 佳酿酒吧 → 七彩大排档 → 永利皇宫缆车 → 威尼斯人',
    islands: ['taipa'],
    points: [
      { ...P.carmoSlope, name: '嘉模斜巷', note: '小八同款' },
      { lat: 22.1548, lng: 113.5572, area: 'taipa', name: 'Dino 汉堡', note: 'Dino 同款；济州岛料理，18:00 才营业，别跑空。同款点餐：花生酱蜜糖腌肉双层和牛堡' },
      { lat: 22.1539, lng: 113.5581, area: 'taipa', name: '佳酿酒吧（施督宪正街 86 号）', note: '137910 夜 Bar；同款复古小酒馆、特调，同款对镜机位' },
      { lat: 22.1566, lng: 113.5556, area: 'taipa', name: '七彩大排档（金利达花园商场店）', note: '189 大排档' },
      { ...P.wynnPalace, name: '永利皇宫缆车' },
      { ...P.venetian, name: '威尼斯人酒店', note: '珉奎同款；导航：望德圣母湾马路 / 连贯公路 公交站' },
    ],
  },
  {
    id: 'irene-oneday',
    group: 'kpop',
    star: '裴珠泫（Irene）',
    title: '裴珠泫（Irene）澳门一日闭环打卡路线',
    summary: '半岛老城 → 路环文艺街区 → 氹仔官也街 → 金光大道威尼斯人，不走回头路，全部是她同款',
    islands: ['peninsula', 'coloane', 'taipa'],
    tips: ['交通：半岛→路环可以坐公交；路环到氹仔坐公交或打车更省心', '节奏：上午半岛甜品，中午路环闲逛，下午氹仔，晚上威尼斯人吃饭'],
    points: [
      { lat: 22.1924, lng: 113.5418, area: 'peninsula-center', name: '玛嘉烈蛋挞 Margaret\'s Café e Nata', where: '大堂区马统领街 66 号', note: '同款葡式蛋挞；吃完在新马路附近散步' },
      { lat: 22.1929, lng: 113.5409, area: 'peninsula-center', name: '柠檬车露 LemonCello', note: '同款柠檬、红番石榴冰淇淋；离玛嘉烈不远，老城步行可达' },
      { lat: 22.1176, lng: 113.5509, area: 'coloane', name: '安德鲁饼店（路环总店）Lord Stow\'s', where: '路环戴绅礼街 1 号地下', note: '同款蛋挞、甜甜圈；路环渔村拍照很出片' },
      { lat: 22.117, lng: 113.5502, area: 'coloane', name: '小日子', where: '路环中街 50 号 A', note: '同款店内饮品；路环海边歇脚' },
      { lat: 22.1534, lng: 113.5574, area: 'taipa', name: '葡多利正宗葡国菜 PORTUGALIA', where: '氹仔嘉模堂区买卖街 5 号地铺', note: '同款葡式正餐、橙汁特调' },
      { ...near(P.venetian, 0.0002, 0.0003), name: '北方馆（威尼斯人店）', where: '路氹威尼斯人 1 层 1015 号', note: '同款担担面、麻婆豆腐、锅包肉、秋天的茄子；逛完威尼斯人收尾就餐' },
    ],
  },
  {
    id: 'zb1-taipa',
    group: 'kpop',
    star: '章昊、奎彬、Ricky（ZB1）',
    title: 'ZB1 章昊、奎彬、Ricky 澳门闭环打卡一日路线',
    summary: '下午官也街片区奶茶、抹茶甜品、炖奶 → 傍晚津悦轩聚餐 → 晚上伦敦人买蛋挞、拍照',
    islands: ['taipa'],
    points: [
      { lat: 22.1537, lng: 113.5586, area: 'taipa', name: '茶百道（氹仔官也街店）', where: '氹仔木铎街 41 号地下', note: '奎彬同款杨枝甘露，逛街随手买的饮品' },
      { lat: 22.1534, lng: 113.5581, area: 'taipa', name: '澳门抹茶 Matcha Macau（官也街店）', note: '奎彬同款抹茶鸡蛋仔冰淇淋，抹茶浓度高' },
      { lat: 22.1541, lng: 113.5571, area: 'taipa', name: '义顺牛奶（官也街附近）', note: 'Ricky 从小就吃的老店，老牌港澳炖奶' },
      { lat: 22.1545, lng: 113.5578, area: 'taipa', name: '津悦轩 ZeonJyutHin', where: '氹仔告利雅施利华街', note: 'ZB1 成员集体聚餐（粥、火锅、特色炒菜海鲜），适合正餐' },
      { ...near(P.londoner, 0.0003, -0.0005), name: '安德鲁饼店（伦敦人店）', where: '路氹伦敦人 L2-2113', note: '章昊同款葡式蛋挞；比路环总店人少、不用长时间排队' },
      { ...P.bigBen, name: '澳门伦敦人', note: 'ZB1 团体偶遇打卡地：钟楼、大厅、网红红色楼梯，拍照出片' },
    ],
  },
];

export const idolRouteById = (id: string) => IDOL_ROUTES.find((r) => r.id === id);

// ───────────────────── 明星同款店铺 / 景点 ─────────────────────
export interface IdolSpot {
  name: string;
  stars: string;
  /** 空数组 = 其他明星（韩娱、内娱都显示） */
  groups: IdolGroup[];
  note?: string;
}

export const IDOL_SHOPS: IdolSpot[] = [
  { name: '大利来记猪扒包（官也街）', stars: '谢霆锋、Angelababy', groups: ['cpop'], note: '跑男节目到访' },
  { name: '莫义记（官也街）', stars: '周润发', groups: ['cpop'], note: '榴莲雪糕老店' },
  { name: '华嫂冰室（银河分店）', stars: '时代少年团、方力申、吴柏豪', groups: ['cpop'], note: '偶遇打卡' },
  { name: '丰收台葡国餐厅（皇朝区）', stars: '高圆圆、秦岚、于文文、张天爱、王祖蓝等', groups: ['cpop'], note: '《澳门双行线》录制地' },
  { name: '马交茶档', stars: '王俊凯', groups: ['cpop'], note: '氹仔地堡街 103–109 号（柠檬车露旁边那家）' },
  { name: '巴黎轩（巴黎人铁塔内餐厅）', stars: '丁禹兮、朱正廷、赵今麦', groups: ['cpop'], note: '同款餐厅机位' },
  { name: '巴黎人咖啡馆（巴黎人）', stars: '贝克汉姆', groups: [], note: '同款葡挞打卡点' },
  { name: '安德鲁饼店（伦敦人分店）', stars: 'BLACKPINK、朱一龙', groups: ['kpop', 'cpop'], note: '同款葡挞店' },
  { name: '黄枝记（新马路）', stars: '白鹿', groups: ['cpop'], note: '奔跑吧录制' },
  { name: '荣记豆腐面食（福隆新街）', stars: '周深、SEVENTEEN 成员', groups: ['cpop', 'kpop'], note: '流传打卡' },
  { name: '马庆康咖啡室', stars: '潘玮柏、樊振东', groups: ['cpop'], note: '同款叉烧双蛋饭' },
  { name: '添好运', stars: '毛不易', groups: ['cpop'], note: '同款平价粤式点心、叉烧包' },
  { name: '识食记', stars: '陈赫、王勉', groups: ['cpop'] },
  { name: '海王冰室（置地酒店分店）', stars: '王嘉尔', groups: ['cpop', 'kpop'] },
  { name: '汉普阁', stars: '成毅', groups: ['cpop'], note: '同款海鲜甜品自助餐' },
  { name: '西湾安记（高楼斜巷）', stars: 'hendry（黄冠亨）', groups: ['kpop'] },
  { name: '陈胜记海鲜饭店', stars: 'H2H', groups: [] },
  { name: '世纪咖啡', stars: '赵美延', groups: ['kpop'], note: '同款瓦煲咖啡' },
  { name: '洪瑞珍三明治', stars: '赵美延', groups: ['kpop'] },
  { name: '佳酿酒吧', stars: 'SEVENTEEN', groups: ['kpop'], note: '氹仔旧城区施督宪正街 86 号；复古小酒馆、特调，同款对镜机位' },
  { name: 'Dino Burger（Dino 汉堡）', stars: 'SEVENTEEN', groups: ['kpop'], note: '西坟马路富安大厦地铺 1-C；花生酱蜜糖腌肉双层和牛堡' },
  { name: '大三巴猪扒包', stars: '文俊辉（SEVENTEEN JUN）', groups: ['kpop'], note: '大三巴优衣库对面；同款腊汁猪扒包' },
  { name: '安德鲁饼店（路环本店）', stars: 'NCT WISH', groups: ['kpop'], note: '戴绅礼街 1 号地下；同款葡式蛋挞' },
  { name: '莫义记（官也街 9 号 A 铺）', stars: 'SAKU', groups: [], note: '同款猫山王榴莲雪糕；香芋 + 蓝莓口味鸡蛋仔' },
  { name: '钜记手信（官也街店）', stars: 'RIIZE', groups: ['kpop'], note: '粒粒杏仁饼、紫菜肉松凤凰卷、棋子饼、葡挞、卤水辣牛腱、话梅肉' },
  { name: '花花龙须糖', stars: '池昌旭', groups: ['kpop'], note: '氹仔地堡街 358 号氹仔街市 1 楼 008；非遗龙须糖，杨枝甘露口味，适合伴手礼' },
  { name: '糖朝盛世', stars: '柳智敏（Karina）', groups: ['kpop'], note: '氹仔孙逸仙博士大马路 634 号泉鸿花园地下 O 铺或新桥墨山街总店；芒果、榴莲班戟，店内有 Karina 签名' },
];

export const IDOL_SIGHTS: IdolSpot[] = [
  { name: '澳门伦敦人（大本钟、英伦长廊）', stars: '肖战', groups: ['cpop'], note: '肖战同款打卡机位；多个综艺外景' },
  { name: '澳门巴黎人铁塔、爱情锁桥、花园', stars: '赵露思、张艺兴、昆凌、吴昕、赵今麦', groups: ['cpop'], note: '大量明星写真外景' },
  { name: '银河度假区 · 钻石大堂、金光综艺馆、天浪淘园', stars: '肖战、赵露思、周深等', groups: ['cpop'], note: '金光综艺馆：湾区升明月、众多歌手演唱会；天浪淘园：奔跑吧澳门特辑水上游戏录制地；莱佛士酒店：欧阳娜娜、黄子弘凡、刘宇、宋雨琦短片 / 杂志拍摄地' },
  { name: '上葡京 · 范思哲酒店、绿茵胜境花园、当奥丰素 1890 餐厅', stars: '赵露思', groups: ['cpop'], note: '官方假日大片拍摄地' },
  { name: '新濠影汇 Club MOP', stars: '王嘉尔', groups: ['cpop', 'kpop'], note: '同款夜店潮地' },
  { name: '大三巴牌坊、恋爱巷、议事亭前地', stars: '任嘉伦、SEVENTEEN（尹净汉、文俊辉）', groups: ['cpop', 'kpop'], note: '流传打卡；跑男开场录制点' },
  { name: '疯堂斜巷', stars: 'SEVENTEEN 成员、李现', groups: ['kpop', 'cpop'], note: '文艺街巷打卡机位' },
  { name: '龙环葡韵（氹仔）+ 官也街片区', stars: '陈赫等', groups: ['cpop'], note: '众多综艺、明星休闲打卡，陈赫美食打卡片区' },
  { name: '永利皇宫（缆车 + 喷泉）', stars: 'ITZY', groups: ['kpop'], note: '晚会、活动明星路透高频打卡' },
  { name: '澳门塔', stars: '时代少年团', groups: ['cpop'], note: '活动期间夜景俯瞰机位' },
  { name: '蒙眼送玫瑰涂鸦墙（官也街）', stars: 'Jennie', groups: ['kpop'], note: '神还原同款背景，借位拍照' },
  { name: '电话亭：梳打冰室（官也街附近）', stars: '黄朔', groups: ['cpop'] },
  { name: '世纪咖啡（官也街旁边小巷子）', stars: '檀健次', groups: ['cpop'] },
  { name: '凼仔顺达电行车', stars: '檀健次', groups: ['cpop'] },
  { name: '澳门中央图书馆', stars: '李现', groups: ['cpop'] },
  { name: '腊八节周边', stars: '李现', groups: ['cpop'] },
];

/** 按韩娱 / 内娱筛选；两个都没选 = 全部 */
export function filterIdol<T extends { group?: IdolGroup; groups?: IdolGroup[] }>(items: T[], picked: IdolGroup[]): T[] {
  if (!picked.length) return items;
  return items.filter((x) => (x.group ? picked.includes(x.group) : !x.groups?.length || x.groups.some((g) => picked.includes(g))));
}

export const IDOL_SOURCE_TITLE = '澳伴追星攻略（团队整理：明星同款路线与店铺）';

export type { L as IdolText };
