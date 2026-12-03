/** 粤语 / 普通话 / 英语：语言识别、常用句匹配（前后端共用） */
import data from '@/data/phrases.json';

export type TLang = 'cmn' | 'yue' | 'en';
export interface Phrase {
  id: string;
  scene: 'basic' | 'way' | 'food' | 'help';
  cmn: string;
  yue: string;
  en: string;
}
export const PHRASES = data.phrases as Phrase[];

export const TLANG_NAME: Record<TLang, { zh: string; en: string }> = {
  cmn: { zh: '普通话', en: 'Mandarin' },
  yue: { zh: '粤语', en: 'Cantonese' },
  en: { zh: '英语', en: 'English' },
};

/** 粤语口语常用字：出现就当粤语 */
const YUE = /[嘅咗唔喺啲嘢佢乜冇嚟睇俾噉哋嗰冧攞揾搵咪嘞喎囉啱]|點解|点解|唔該|而家|琴日|聽日|邊度|边度|點樣|点样|幾多|几多|呢個|呢个|呢度|邊個|边个|係咪|系咪/;

export function detectLang(text: string): TLang {
  const han = (text.match(/[㐀-鿿]/g) ?? []).length;
  const latin = (text.match(/[a-zA-Z]/g) ?? []).length;
  if (latin > han * 2) return 'en';
  if (YUE.test(text)) return 'yue';
  return 'cmn';
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/（.*?）|\(.*?\)/g, '')
    .replace(/[\s，。！？、,.!?'"“”‘’~～]/g, '');

/** 和常用句一致（忽略标点和简繁）就直接用整理好的译文 */
export function matchPhrase(text: string, from: TLang, toHans: (s: string) => string = (x) => x): Phrase | undefined {
  const n = norm(toHans(text));
  if (!n) return undefined;
  return PHRASES.find((p) => (from === 'en' ? [p.en] : [p.cmn, p.yue]).some((x) => norm(toHans(x)) === n));
}
