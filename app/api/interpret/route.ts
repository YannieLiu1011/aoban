import { DASHSCOPE_CONFIGURED, DashscopeError, interpretAudio } from '@/lib/aliyun';
import { toHans, toHant } from '@/lib/hant';
import { fail, json } from '@/lib/http';
import type { TLang } from '@/lib/translate';

export const dynamic = 'force-dynamic';

const LANGS: TLang[] = ['cmn', 'yue', 'en'];
/** 一句话最多约 30 秒（16kHz 16bit 单声道 WAV ≈ 1MB，base64 后约 1.3MB） */
const MAX_B64 = 1_400_000;

export async function POST(req: Request) {
  if (!DASHSCOPE_CONFIGURED) return fail('语音翻译未配置（缺少 DASHSCOPE_API_KEY）', 501);
  const body = (await req.json().catch(() => null)) as { audio?: string; from?: TLang; to?: TLang } | null;
  const audio = body?.audio ?? '';
  const from = body?.from;
  const to = body?.to;
  if (!audio || !from || !to || !LANGS.includes(from) || !LANGS.includes(to)) return fail('缺少录音或语言');
  if (audio.length > MAX_B64) return fail('这句话太长了，分几句说', 413);
  try {
    let { src, out } = await interpretAudio(audio, from, to);
    if (to === 'yue') out = toHant(out);
    if (to === 'cmn') out = toHans(out);
    if (from === 'cmn') src = toHans(src);
    return json({ src, out, engine: 'dashscope' });
  } catch (e) {
    const status = e instanceof DashscopeError ? e.status : 502;
    const msg = e instanceof Error ? e.message : String(e);
    return fail(status === 401 ? '阿里云 API Key 无效，请检查 DASHSCOPE_API_KEY' : status === 429 ? '语音翻译请求太频繁或额度用完了' : `语音翻译失败：${msg}`, status >= 400 && status < 600 ? status : 502);
  }
}
