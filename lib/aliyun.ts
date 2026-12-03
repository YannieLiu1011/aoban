/**
 * 阿里云百炼：语音翻译（千问 LiveTranslate，OpenAI 兼容接口）。
 * 浏览器把一句话的录音（16kHz WAV）传给 /api/interpret，这里转发给百炼，密钥只在服务器上。
 * 文档：https://help.aliyun.com/zh/model-studio/qwen3-livetranslate-flash-api
 */
import type { TLang } from './translate';

const KEY = process.env.DASHSCOPE_API_KEY ?? '';
const BASE = (process.env.DASHSCOPE_BASE_URL || 'https://dashscope.aliyuncs.com/compatible-mode/v1').replace(/\/$/, '');
const MODEL = process.env.DASHSCOPE_TRANSLATE_MODEL || 'qwen3-livetranslate-flash';
export const DASHSCOPE_CONFIGURED = Boolean(KEY);

/** 百炼的语种代码：普通话 zh、粤语 yue、英语 en */
const CODE: Record<TLang, string> = { cmn: 'zh', yue: 'yue', en: 'en' };

export class DashscopeError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** 调一次模型：把音频翻成 target 语言，读完流式结果拼成整句 */
async function once(wavBase64: string, source: TLang | undefined, target: TLang): Promise<string> {
  const res = await fetch(`${BASE}/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: MODEL,
      messages: [{ role: 'user', content: [{ type: 'input_audio', input_audio: { data: `data:;base64,${wavBase64}`, format: 'wav' } }] }],
      modalities: ['text'],
      stream: true,
      translation_options: { ...(source ? { source_lang: CODE[source] } : {}), target_lang: CODE[target] },
    }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok || !res.body) {
    const text = await res.text().catch(() => '');
    let msg = text.slice(0, 200);
    try {
      msg = JSON.parse(text).error?.message ?? msg;
    } catch {
      /* 不是 JSON */
    }
    throw new DashscopeError(res.status, msg);
  }
  // 读 SSE：每行 data: {...}，取 choices[0].delta.content
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  let out = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const lines = buf.split('\n');
    buf = lines.pop() ?? '';
    for (const line of lines) {
      const l = line.trim();
      if (!l.startsWith('data:')) continue;
      const data = l.slice(5).trim();
      if (data === '[DONE]') continue;
      try {
        const j = JSON.parse(data) as { choices?: { delta?: { content?: string } }[] };
        out += j.choices?.[0]?.delta?.content ?? '';
      } catch {
        /* 半行，等下一块 */
      }
    }
  }
  return out.trim();
}

/**
 * 一句话：同时要译文和原文（原文 = 翻成说话人自己的语言），两次请求并行。
 * 原文失败不影响译文。
 */
export async function interpretAudio(wavBase64: string, from: TLang, to: TLang): Promise<{ src: string; out: string }> {
  const [out, src] = await Promise.all([once(wavBase64, from, to), once(wavBase64, from, from).catch(() => '')]);
  return { out, src };
}

// ───────────────────────── 语音合成（千问 TTS）─────────────────────────
/** 百炼原生接口地址：由 OpenAI 兼容地址推出来（…/compatible-mode/v1 → …/api/v1），也可以单独配置 */
const NATIVE = (process.env.DASHSCOPE_NATIVE_URL || BASE.replace(/\/compatible-mode\/v1$/, '/api/v1')).replace(/\/$/, '');
const TTS_MODEL = process.env.DASHSCOPE_TTS_MODEL || 'qwen3-tts-flash';
/** 音色：粤语用「粤语-阿清」Kiki，普通话 Cherry，英语 Jennifer */
const VOICE: Record<TLang, string> = {
  yue: process.env.DASHSCOPE_VOICE_YUE || 'Kiki',
  cmn: process.env.DASHSCOPE_VOICE_CMN || 'Cherry',
  en: process.env.DASHSCOPE_VOICE_EN || 'Jennifer',
};
const LANG_TYPE: Record<TLang, string | undefined> = { cmn: 'Chinese', en: 'English', yue: undefined };

const ttsCache = new Map<string, { url: string; until: number }>();

/** 合成语音，返回音频地址（百炼给的地址 24 小时有效，这里缓存 20 小时，同一句不重复花额度） */
export async function synthesize(text: string, lang: TLang): Promise<string> {
  const key = `${lang}|${text}`;
  const hit = ttsCache.get(key);
  if (hit && hit.until > Date.now()) return hit.url;
  const res = await fetch(`${NATIVE}/services/aigc/multimodal-generation/generation`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: TTS_MODEL,
      input: { text: text.slice(0, 280), voice: VOICE[lang], ...(LANG_TYPE[lang] ? { language_type: LANG_TYPE[lang] } : {}) },
    }),
    signal: AbortSignal.timeout(30_000),
  });
  const j = (await res.json().catch(() => ({}))) as { output?: { audio?: { url?: string; data?: string } }; message?: string; code?: string };
  const url = j.output?.audio?.url || (j.output?.audio?.data ? `data:audio/wav;base64,${j.output.audio.data}` : '');
  if (!res.ok || !url) throw new DashscopeError(res.status || 502, j.message || j.code || '语音合成没有返回音频');
  if (ttsCache.size > 300) ttsCache.clear();
  ttsCache.set(key, { url, until: Date.now() + 20 * 3600_000 });
  return url;
}
