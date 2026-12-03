/**
 * 浏览器语音：识别（Web Speech API）和朗读（speechSynthesis）。
 * iPhone Safari、电脑 Chrome / Edge 支持识别；安卓 App 内置浏览器一般不支持，只能打字。
 */
import type { TLang } from './translate';

type Rec = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};

export function recognitionSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as Record<string, unknown>;
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

const isSafari = () => typeof navigator !== 'undefined' && /^((?!chrome|android|crios|fxios|edg).)*safari/i.test(navigator.userAgent);

/** 识别用的语言代码：Chrome 粤语用 yue-Hant-HK，Safari 用 zh-HK */
export function recLang(l: TLang): string {
  if (l === 'en') return 'en-US';
  if (l === 'cmn') return 'zh-CN';
  return isSafari() ? 'zh-HK' : 'yue-Hant-HK';
}

export function createRecognition(l: TLang, continuous: boolean): Rec | null {
  if (!recognitionSupported()) return null;
  const w = window as unknown as Record<string, new () => Rec>;
  const R = w.SpeechRecognition || w.webkitSpeechRecognition;
  const r = new R();
  r.lang = recLang(l);
  r.continuous = continuous;
  r.interimResults = true;
  r.maxAlternatives = 1;
  return r;
}

const TTS: Record<TLang, string[]> = { cmn: ['zh-CN', 'cmn', 'zh'], yue: ['zh-HK', 'yue', 'zh-MO'], en: ['en-US', 'en-GB', 'en'] };

function pickVoice(l: TLang): SpeechSynthesisVoice | undefined {
  if (typeof speechSynthesis === 'undefined') return undefined;
  const voices = speechSynthesis.getVoices();
  for (const code of TTS[l]) {
    const v = voices.find((x) => x.lang.replace('_', '-').toLowerCase().startsWith(code.toLowerCase()));
    if (v) return v;
  }
  return undefined;
}

// ───────── 云端朗读（阿里云千问 TTS）：设备没有粤语声音时也能播 ─────────
let cloudTts = false;
let audioEl: HTMLAudioElement | null = null;
export function setCloudTts(on: boolean) {
  cloudTts = on;
}

/** 一段 0.05 秒的静音 WAV，用来在用户点击时「解锁」播放（iPhone 要求先由点击触发一次播放） */
function silentWav(): string {
  const n = 800;
  const b = new Uint8Array(44 + n * 2);
  const dv = new DataView(b.buffer);
  const w = (o: number, t: string) => [...t].forEach((c, i) => (b[o + i] = c.charCodeAt(0)));
  w(0, 'RIFF');
  dv.setUint32(4, 36 + n * 2, true);
  w(8, 'WAVEfmt ');
  dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true);
  dv.setUint16(22, 1, true);
  dv.setUint32(24, 16000, true);
  dv.setUint32(28, 32000, true);
  dv.setUint16(32, 2, true);
  dv.setUint16(34, 16, true);
  w(36, 'data');
  dv.setUint32(40, n * 2, true);
  let bin = '';
  b.forEach((x) => (bin += String.fromCharCode(x)));
  return `data:audio/wav;base64,${btoa(bin)}`;
}

/** 在用户点击时调用一次，之后异步拿到的音频也能播 */
export function unlockAudio() {
  if (audioEl || typeof Audio === 'undefined') return;
  audioEl = new Audio();
  audioEl.src = silentWav();
  audioEl.play().catch(() => {});
}

async function speakCloud(text: string, l: TLang): Promise<boolean> {
  try {
    const r = await fetch('/api/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, lang: l }) });
    const j = (await r.json()) as { url?: string };
    if (!r.ok || !j.url) return false;
    const el = audioEl ?? (audioEl = new Audio());
    el.pause();
    el.src = j.url;
    await new Promise<void>((resolve, reject) => {
      const done = () => {
        el.onended = el.onerror = null;
        resolve();
      };
      el.onended = done;
      el.onerror = () => reject(new Error('audio'));
      el.play().catch(reject);
      setTimeout(done, Math.min(60_000, 4000 + text.length * 400));
    });
    return true;
  } catch {
    return false;
  }
}

/** 这台设备有没有这种语言的朗读声音（粤语声音不是每台设备都有） */
export function hasVoice(l: TLang): boolean {
  if (cloudTts) return true;
  if (typeof speechSynthesis === 'undefined') return false;
  if (!speechSynthesis.getVoices().length) return l !== 'yue';
  return Boolean(pickVoice(l));
}

export async function speak(text: string, l: TLang, rate = 1): Promise<void> {
  if (cloudTts && text) {
    stopSpeaking();
    if (await speakCloud(text, l)) return;
  }
  return speakLocal(text, l, rate);
}

function speakLocal(text: string, l: TLang, rate = 1): Promise<void> {
  return new Promise((resolve) => {
    if (typeof speechSynthesis === 'undefined' || !text) return resolve();
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = TTS[l][0];
    const v = pickVoice(l);
    try {
      if (v) u.voice = v;
    } catch {
      /* 个别浏览器不让设声音，用默认的 */
    }
    u.rate = rate;
    u.onend = () => resolve();
    u.onerror = () => resolve();
    speechSynthesis.speak(u);
  });
}

export function stopSpeaking() {
  if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
  audioEl?.pause();
}

export const REC_ERROR: Record<string, { zh: string; en: string }> = {
  'not-allowed': { zh: '没有麦克风权限：请在浏览器或手机设置里允许使用麦克风。', en: 'Microphone blocked — allow it in your browser or phone settings.' },
  'service-not-allowed': { zh: '没有麦克风权限：请在浏览器或手机设置里允许使用麦克风。', en: 'Microphone blocked — allow it in your browser or phone settings.' },
  network: { zh: '语音识别服务连不上（有的网络连不上浏览器的识别服务），可以先打字翻译。', en: "Can't reach the speech service on this network — type instead for now." },
  'no-speech': { zh: '没听到声音，靠近一点再说一次。', en: "Didn't hear anything — try again a bit closer." },
  'audio-capture': { zh: '找不到麦克风。', en: 'No microphone found.' },
  'language-not-supported': { zh: '这个浏览器不支持这种语言的语音识别，可以换 Chrome 或 Safari，或者打字。', en: "This browser can't recognise that language — try Chrome or Safari, or type." },
};
