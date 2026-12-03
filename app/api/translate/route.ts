import { llm } from '@/lib/llm';
import { toHans, toHant } from '@/lib/hant';
import { detectLang, matchPhrase, type TLang } from '@/lib/translate';
import { ZHIHU_CONFIGURED, zhida } from '@/lib/zhihu';
import { fail, json } from '@/lib/http';

export const dynamic = 'force-dynamic';

const LANGS: TLang[] = ['cmn', 'yue', 'en'];
const STYLE: Record<TLang, string> = {
  cmn: '简体中文（普通话书面语）',
  yue: '港澳粤语口语（用繁体字和粤语口语字，例如「唔該」「喺邊度」「幾多錢」「係咪」，不要写成普通话书面语）',
  en: '自然、口语化的英语',
};
const NAME: Record<TLang, string> = { cmn: '普通话', yue: '粤语', en: '英语' };

/** 把模型回复清理成纯译文：去掉 Markdown、引号、「译文：」之类的前缀，只要第一段 */
function clean(s: string): string {
  let t = s.replace(/\*\*/g, '').replace(/^#+\s*/gm, '').trim();
  t = t.replace(/^(译文|翻译|译|Translation)\s*[:：]\s*/i, '');
  t = t.split(/\n\s*\n/)[0].trim();
  t = t.replace(/^["“「『]+|["”」』]+$/g, '').trim();
  return t;
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { text?: string; from?: TLang | 'auto'; to?: TLang } | null;
  const text = (body?.text ?? '').trim().slice(0, 800);
  const to = body?.to;
  if (!text || !to || !LANGS.includes(to)) return fail('缺少要翻译的文字或目标语言');
  let from: TLang = body?.from && body.from !== 'auto' && LANGS.includes(body.from) ? body.from : detectLang(text);
  if (from === to) {
    // 普通话 ⇄ 粤语以外的同语言：只做简繁整理
    return json({ text: to === 'yue' ? toHant(text) : to === 'cmn' ? toHans(text) : text, from, to, engine: 'same' });
  }

  const hit = matchPhrase(text, from, toHans);
  if (hit) return json({ text: hit[to], from, to, engine: 'phrasebook' });

  const prompt = `请把下面的${NAME[from]}翻译成${STYLE[to]}。只输出译文本身，不要解释、不要加引号、不要注音、不要列出多个版本。\n\n原文：${text}`;
  let out = '';
  let engine = '';
  if (ZHIHU_CONFIGURED) {
    try {
      out = clean((await zhida(prompt)).answer);
      engine = 'zhida';
    } catch {
      /* 直答出错就用备用模型 */
    }
  }
  if (!out) {
    const r = await llm(
      [
        { role: 'system', content: '你是专业的口译员，负责普通话、港澳粤语、英语之间的互译。' },
        { role: 'user', content: prompt },
      ],
      { maxTokens: 400 },
    );
    if (r) {
      out = clean(r);
      engine = 'llm';
    }
  }
  if (!out) {
    return json({
      text: to === 'en' ? `[Demo] Translation will appear here once Zhihu Zhida is connected.` : to === 'yue' ? '【示例】接入知乎直答後，呢度會顯示譯文。' : '【示例】接入知乎直答后，这里会显示译文。',
      from,
      to,
      engine: 'demo',
      demo: true,
    });
  }
  if (to === 'yue') out = toHant(out);
  if (to === 'cmn') out = toHans(out);
  return json({ text: out, from, to, engine });
}
