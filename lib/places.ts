import placesData from '@/data/places.json';
import type { Place, PrefTag } from './types';

export const PLACES = placesData.places as Place[];

/** 澳门主要口岸（坐标为近似值，上线前请核对） */
export interface Port {
  id: string;
  name: { zh: string; en: string };
  aliases: string[];
  lat: number;
  lng: number;
  tip: { zh: string; en: string };
}
export const PORTS: Port[] = [
  { id: 'hengqin', name: { zh: '横琴口岸', en: 'Hengqin Port' }, aliases: ['横琴口岸', '横琴', '莲花口岸'], lat: 22.1405, lng: 113.5404, tip: { zh: '过关后在口岸外可以坐巴士或打车，到路氹很近。', en: 'Buses and taxis wait outside; Cotai is close by.' } },
  { id: 'border-gate', name: { zh: '关闸', en: 'Border Gate' }, aliases: ['关闸', '拱北', '珠海口岸'], lat: 22.2153, lng: 113.5497, tip: { zh: '关闸巴士总站有多条线路去市区。', en: 'The Border Gate bus terminus has many routes into town.' } },
  { id: 'hzmb', name: { zh: '港珠澳大桥澳门口岸', en: 'HZMB Macau Port' }, aliases: ['港珠澳大桥', '大桥口岸'], lat: 22.163, lng: 113.585, tip: { zh: '口岸有巴士和接驳车到市区，打车也方便。', en: 'Buses, shuttles and taxis connect to town.' } },
  { id: 'outer-harbour', name: { zh: '外港码头', en: 'Outer Harbour Ferry Terminal' }, aliases: ['外港码头', '外港'], lat: 22.1975, lng: 113.559, tip: { zh: '从香港坐船到这里，离半岛景点近。', en: 'Ferries from Hong Kong arrive here, close to the peninsula sights.' } },
  { id: 'taipa-ferry', name: { zh: '氹仔码头', en: 'Taipa Ferry Terminal' }, aliases: ['氹仔码头', '凼仔码头'], lat: 22.1594, lng: 113.5799, tip: { zh: '在机场旁边，去路氹和氹仔旧城区方便。', en: 'Next to the airport; handy for Cotai and Taipa Village.' } },
];
export const portById = (id?: string) => PORTS.find((p) => p.id === id);

/** 从一句话里找出发 / 返回的口岸：「从横琴口岸出发」「晚上回到横琴口岸」 */
export function findPorts(text: string): { start?: string; end?: string } {
  const out: { start?: string; end?: string } = {};
  for (const p of PORTS) {
    // 同一个口岸可能出现两次（「从横琴口岸出发……晚上回到横琴口岸」），每一处都看
    const alias = p.aliases.find((a) => text.includes(a));
    if (!alias) continue;
    for (let i = text.indexOf(alias); i >= 0; i = text.indexOf(alias, i + alias.length)) {
      const before = text.slice(Math.max(0, i - 6), i);
      const after = text.slice(i + alias.length, i + alias.length + 6);
      if (/回到|返回|回去|回$|到$/.test(before) || /结束|离开|回去|出关/.test(after)) out.end ??= p.id;
      else if (/从|在|由/.test(before) || /出发|入境|过来|进来|开始|上岸|下船|抵达|到达/.test(after)) out.start ??= p.id;
    }
  }
  return out;
}
export const placeById = (id: string) => PLACES.find((p) => p.id === id);

/** 口语里常见的叫法 */
export const ALIASES: Record<string, string[]> = {
  'ruins-st-paul': ['大三巴', '牌坊', '圣保禄'],
  'mount-fortress': ['大炮台', '澳门博物馆'],
  'na-tcha-temple': ['哪吒庙', '旧城墙'],
  'travessa-amor': ['恋爱巷'],
  'senado-square': ['议事亭', '喷水池'],
  'st-dominic': ['玫瑰堂'],
  'lou-kau-mansion': ['卢家大屋', '卢家'],
  'felicidade-street': ['福隆新街', '福隆'],
  'lilau-square': ['亚婆井'],
  'mandarins-house': ['郑家大屋', '郑家'],
  'st-joseph-seminary': ['岗顶', '圣若瑟', '何东图书馆'],
  'a-ma-temple': ['妈阁'],
  'penha-hill': ['主教山', '西望洋'],
  'macau-tower': ['旅游塔', '澳门塔'],
  'tap-seac': ['塔石'],
  'guia-lighthouse': ['东望洋', '灯塔', '松山'],
  'art-museum': ['艺术博物馆'],
  'fishermans-wharf': ['渔人码头'],
  'cunha-street': ['官也街'],
  'taipa-houses': ['龙环葡韵'],
  venetian: ['威尼斯人'],
  'coloane-village': ['路环'],
  'hac-sa-beach': ['黑沙'],
  'parisian-eiffel': ['巴黎人', '埃菲尔铁塔', '小铁塔'],
  londoner: ['伦敦人', '大本钟', 'Londoner'],
  'wynn-palace': ['永利皇宫', '观光缆车', '永利缆车'],
  'grand-lisboa': ['新葡京', '新马路', '葡京'],
  'giant-panda': ['大熊猫', '熊猫馆'],
  'margaret-egg-tart': ['玛嘉烈', 'Margaret'],
  'wong-chi-kei': ['黄枝记'],
  'yee-shun': ['义顺', '双皮奶'],
  'cheong-kei': ['祥记面家', '祥记'],
  'chan-kwong-kei': ['陈光记'],
  'tai-lei-loi-kei': ['大利来', '猪扒包'],
  'mok-yi-kei': ['莫义记', '榴莲雪糕'],
  'lord-stows': ['安德鲁', 'Lord Stow'],
};

/** 找出一段文字里提到的所有地点（按出现顺序） */
export function findPlaces(text: string): Place[] {
  const t = text.toLowerCase();
  const hits: { p: Place; at: number }[] = [];
  for (const p of PLACES) {
    const names = [p.name.zh, p.name.en.toLowerCase(), ...(ALIASES[p.id] ?? [])];
    let at = -1;
    for (const n of names) {
      const i = t.indexOf(n.toLowerCase());
      if (i >= 0 && (at < 0 || i < at)) at = i;
    }
    if (at >= 0) hits.push({ p, at });
  }
  return hits.sort((a, b) => a.at - b.at).map((h) => h.p);
}

/** 两点距离（公里） */
export function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

/** 从文字里推断兴趣标签（用于收藏夹和对话） */
export function inferTags(text: string): PrefTag[] {
  const rules: [PrefTag, RegExp][] = [
    ['first', /第一次|头一回|首次/],
    ['history', /历史|古迹|世遗|建筑|教堂|庙/],
    ['quiet', /人少|小众|安静|避开人群|冷门/],
    ['food', /美食|好吃|小吃|餐厅|葡挞|蛋挞|茶餐厅|吃货|爱吃|探店/],
    ['photo', /拍照|出片|打卡|机位/],
    ['nature', /海边|海滩|爬山|徒步|自然/],
    ['relaxed', /轻松|慢节奏|不想太累|随便逛|少走路|走路不要太多|不想走太多|走不动|不要太累/],
    ['family', /带娃|亲子|老人|父母|爸妈|长辈|爷爷|奶奶|外公|外婆|家人|一家/],
    ['elder', /老人|父母|爸妈|长辈|爷爷|奶奶|外公|外婆/],
    ['kids', /带娃|亲子|小孩|孩子|宝宝|儿童/],
    ['couple', /情侣|男朋友|女朋友|对象|老公|老婆|约会|蜜月/],
    ['friends', /朋友|闺蜜|同学|兄弟/],
    ['idol', /追星|同款|明星|爱豆|演唱会|取景/],
    ['kpop', /韩团|韩娱|SEVENTEEN|克拉|BLACKPINK|Irene|ZB1|NCT/i],
    ['cpop', /内娱|肖战|赵露思|黄子弘凡|奔跑吧|跑男|捕风追影/],
  ];
  const tags = new Set(rules.filter(([, re]) => re.test(text)).map(([tag]) => tag));
  return withParents([...tags]);
}

/** 分级标签：选了子标签就自动带上父标签（带老人 → 家庭 → 出游；韩娱 → 追星） */
export const TAG_PARENT: Partial<Record<PrefTag, PrefTag>> = {
  kpop: 'idol', cpop: 'idol', solo: 'trip', couple: 'trip', family: 'trip', friends: 'trip', elder: 'family', kids: 'family',
};
export function withParents(tags: PrefTag[]): PrefTag[] {
  const out = new Set(tags);
  for (const t of tags) for (let p = TAG_PARENT[t]; p; p = TAG_PARENT[p]) out.add(p);
  return [...out];
}
