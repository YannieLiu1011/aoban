/**
 * 简体 ⇄ 繁体转换（离线，不调接口）。
 * 字表和双字词表由 ICU 的 Hans-Hant 转换规则生成：先按词（如「头发→頭髮」「面条→麵條」），再按字。
 */
import map from './hant-map.json';

function pairs(s: string): Map<string, string> {
  const m = new Map<string, string>();
  const chars = Array.from(s);
  for (let i = 0; i + 1 < chars.length; i += 2) m.set(chars[i], chars[i + 1]);
  return m;
}
const S2T = pairs(map.s2t);
const T2S = pairs(map.t2s);
const PHRASES = map.phrases as Record<string, string>;
const HAN = /[㐀-鿿]/;

export function toHant(text: string): string {
  if (!text || !HAN.test(text)) return text;
  const chars = Array.from(text);
  let out = '';
  for (let i = 0; i < chars.length; i++) {
    const two = chars[i] + (chars[i + 1] ?? '');
    const p = PHRASES[two];
    if (p) {
      out += p;
      i++;
      continue;
    }
    out += S2T.get(chars[i]) ?? chars[i];
  }
  return out;
}

export function toHans(text: string): string {
  if (!text || !HAN.test(text)) return text;
  let out = '';
  for (const c of text) out += T2S.get(c) ?? c;
  return out;
}
