import { DASHSCOPE_CONFIGURED, DashscopeError, synthesize } from '@/lib/aliyun';
import { fail, json } from '@/lib/http';
import type { TLang } from '@/lib/translate';

export const dynamic = 'force-dynamic';

/** 把译文念出来：设备没有粤语声音时也能播（阿里云千问 TTS） */
export async function POST(req: Request) {
  if (!DASHSCOPE_CONFIGURED) return fail('语音合成未配置', 501);
  const body = (await req.json().catch(() => null)) as { text?: string; lang?: TLang } | null;
  const text = (body?.text ?? '').trim();
  const lang = body?.lang;
  if (!text || !lang || !['cmn', 'yue', 'en'].includes(lang)) return fail('缺少文字或语言');
  try {
    return json({ url: await synthesize(text, lang) });
  } catch (e) {
    const status = e instanceof DashscopeError ? e.status : 502;
    return fail(`语音合成失败：${e instanceof Error ? e.message : e}`, status >= 400 && status < 600 ? status : 502);
  }
}
