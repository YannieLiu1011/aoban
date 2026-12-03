/**
 * 麦克风录音 + 简单的静音检测：说完一句（停顿约 0.7 秒）就切出一段 16kHz 单声道 WAV。
 * 不依赖浏览器的语音识别，iPhone、安卓 App、电脑浏览器都能用（需要麦克风权限和 https）。
 */

export interface RecorderOptions {
  /** 一直听（同声传译）；false = 说完一句就停 */
  continuous: boolean;
  onSegment: (wavBase64: string, seconds: number) => void;
  /** 0–1 的音量，用来画说话指示 */
  onLevel?: (level: number, speaking: boolean) => void;
  onError?: (code: 'not-allowed' | 'audio-capture' | 'unsupported') => void;
  onStop?: () => void;
}

const RATE = 16000;
const SILENCE_MS = 700;
const MIN_SPEECH_MS = 350;
const MAX_SEG_MS = 25000;

export function recorderSupported(): boolean {
  return typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia) && typeof window !== 'undefined' && Boolean(window.AudioContext || (window as unknown as { webkitAudioContext?: unknown }).webkitAudioContext);
}

function toWavBase64(chunks: Float32Array[], inRate: number): { b64: string; seconds: number } {
  const total = chunks.reduce((n, c) => n + c.length, 0);
  const ratio = inRate / RATE;
  const outLen = Math.floor(total / ratio);
  const pcm = new Int16Array(outLen);
  // 线性取平均降采样
  let ci = 0;
  let off = 0;
  const get = (i: number) => {
    while (ci < chunks.length && i - off >= chunks[ci].length) {
      off += chunks[ci].length;
      ci++;
    }
    return ci < chunks.length ? chunks[ci][i - off] : 0;
  };
  for (let i = 0; i < outLen; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.max(start + 1, Math.floor((i + 1) * ratio));
    let sum = 0;
    for (let k = start; k < end; k++) sum += get(k);
    const v = Math.max(-1, Math.min(1, sum / (end - start)));
    pcm[i] = v < 0 ? v * 0x8000 : v * 0x7fff;
  }
  const buf = new ArrayBuffer(44 + pcm.byteLength);
  const dv = new DataView(buf);
  const str = (o: number, s: string) => [...s].forEach((ch, i) => dv.setUint8(o + i, ch.charCodeAt(0)));
  str(0, 'RIFF');
  dv.setUint32(4, 36 + pcm.byteLength, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true);
  dv.setUint16(22, 1, true);
  dv.setUint32(24, RATE, true);
  dv.setUint32(28, RATE * 2, true);
  dv.setUint16(32, 2, true);
  dv.setUint16(34, 16, true);
  str(36, 'data');
  dv.setUint32(40, pcm.byteLength, true);
  new Int16Array(buf, 44).set(pcm);
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { b64: btoa(bin), seconds: outLen / RATE };
}

export class VadRecorder {
  private ctx?: AudioContext;
  private stream?: MediaStream;
  private node?: ScriptProcessorNode;
  private chunks: Float32Array[] = [];
  private pre: Float32Array[] = [];
  private speaking = false;
  private speechMs = 0;
  private silenceMs = 0;
  private segMs = 0;
  private noise = 0.01;
  private stopped = false;
  private paused = false;

  constructor(private o: RecorderOptions) {}

  async start() {
    if (!recorderSupported()) return this.o.onError?.('unsupported');
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
    } catch (e) {
      const name = (e as { name?: string }).name;
      return this.o.onError?.(name === 'NotAllowedError' || name === 'SecurityError' ? 'not-allowed' : 'audio-capture');
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new AC();
    await this.ctx.resume().catch(() => {});
    const src = this.ctx.createMediaStreamSource(this.stream);
    this.node = this.ctx.createScriptProcessor(4096, 1, 1);
    const rate = this.ctx.sampleRate;
    this.node.onaudioprocess = (ev) => {
      if (this.stopped) return;
      const data = new Float32Array(ev.inputBuffer.getChannelData(0));
      const ms = (data.length / rate) * 1000;
      let sq = 0;
      for (let i = 0; i < data.length; i++) sq += data[i] * data[i];
      const rms = Math.sqrt(sq / data.length);
      if (this.paused) return;
      // 自适应噪声底：安静时慢慢跟随
      if (!this.speaking) this.noise = this.noise * 0.95 + rms * 0.05;
      const loud = rms > Math.max(0.015, this.noise * 3);
      this.o.onLevel?.(Math.min(1, rms * 8), this.speaking);
      if (this.speaking) {
        this.chunks.push(data);
        this.segMs += ms;
        if (loud) {
          this.speechMs += ms;
          this.silenceMs = 0;
        } else this.silenceMs += ms;
        if (this.silenceMs >= SILENCE_MS || this.segMs >= MAX_SEG_MS) this.cut(rate);
      } else {
        // 保留开口前的一小段，免得吞掉第一个字
        this.pre.push(data);
        if (this.pre.length > 3) this.pre.shift();
        if (loud) {
          this.speaking = true;
          this.chunks = [...this.pre, data];
          this.pre = [];
          this.speechMs = ms;
          this.silenceMs = 0;
          this.segMs = ms * this.chunks.length;
        }
      }
    };
    src.connect(this.node);
    this.node.connect(this.ctx.destination);
  }

  private cut(rate: number) {
    const enough = this.speechMs >= MIN_SPEECH_MS;
    const chunks = this.chunks;
    this.speaking = false;
    this.chunks = [];
    this.speechMs = this.silenceMs = this.segMs = 0;
    if (enough) {
      const { b64, seconds } = toWavBase64(chunks, rate);
      this.o.onSegment(b64, seconds);
    }
    if (!this.o.continuous && enough) this.stop();
  }

  /** 朗读译文时暂停收音，免得把译文又录进去 */
  pause(p: boolean) {
    this.paused = p;
    if (p) {
      this.speaking = false;
      this.chunks = [];
    }
  }

  /** 手动结束：把已经说的部分也送出去 */
  finish() {
    if (this.speaking && this.ctx) this.cut(this.ctx.sampleRate);
    this.stop();
  }

  stop() {
    if (this.stopped) return;
    this.stopped = true;
    this.node?.disconnect();
    this.stream?.getTracks().forEach((t) => t.stop());
    this.ctx?.close().catch(() => {});
    this.o.onStop?.();
  }
}
