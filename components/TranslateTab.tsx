'use client';

import { useEffect, useRef, useState } from 'react';
import { recorderSupported, VadRecorder } from '@/lib/recorder';
import { createRecognition, hasVoice, REC_ERROR, recognitionSupported, setCloudTts, speak, stopSpeaking, unlockAudio } from '@/lib/speech';
import { PHRASES, TLANG_NAME, type Phrase, type TLang } from '@/lib/translate';
import type { Lang } from '@/lib/types';
import { IconMic, IconSpeaker, IconSwap } from './icons';

interface Item {
  id: string;
  from: TLang;
  to: TLang;
  src: string;
  out?: string;
  engine?: string;
  demo?: boolean;
  failed?: boolean;
  /** 来自录音（云端语音翻译） */
  audio?: boolean;
}

const KEY = 'aoban.translations';
const load = (): Item[] => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]');
  } catch {
    return [];
  }
};
const save = (items: Item[]) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(items.slice(-50)));
  } catch {
    /* 存不下就算了 */
  }
};

const T = {
  zh: {
    title: '翻译',
    sub: '粤语、普通话、英语互译。可以对话轮流说，也可以开同声传译。',
    talk: '对话',
    live: '同声传译',
    me: '我说',
    them: '对方说',
    tapToTalk: '点一下开始说',
    listening: '正在听，说完会自动翻译…',
    stop: '停止',
    startLive: '开始同声传译',
    stopLive: '停止同声传译',
    liveHint: '持续听对方说话，每说完一句就出一句译文，像字幕一样往下滚。戴上耳机再打开「朗读译文」，可以边听边译。',
    autoSpeak: '朗读译文',
    typeHere: '打字翻译，也可以粘贴',
    translate: '翻译',
    phrases: '常用句',
    show: '出示给对方',
    clear: '清空记录',
    noRec: '这个浏览器不支持语音识别（安卓 App 和部分浏览器没有）。可以打字翻译，或者用 iPhone Safari、电脑 Chrome 打开。',
    noVoice: (l: string) => `这台设备没有${l}朗读声音，译文只能看不能听。`,
    demo: '示例',
    phrasebook: '常用句库',
    close: '关闭',
    copy: '复制',
    copied: '已复制',
    retry: '翻译失败，点这里重试',
    scenes: { basic: '基本', way: '问路交通', food: '吃饭买东西', help: '求助' } as Record<Phrase['scene'], string>,
    empty: '还没有翻译记录。点下面的麦克风说话，或者打字。',
    listeningCloud: '正在听，停顿一下就翻译；再点一下立即翻译',
    cloudOn: '语音翻译：阿里云百炼 · 千问 LiveTranslate',
    cloudFail: '语音翻译失败，点那一条重试',
    noMic: '这个浏览器拿不到麦克风（需要 https 和麦克风权限），可以打字翻译。',
  },
  en: {
    title: 'Translate',
    sub: 'Cantonese, Mandarin and English. Take turns in a conversation, or turn on live interpretation.',
    talk: 'Conversation',
    live: 'Live',
    me: 'Me',
    them: 'Them',
    tapToTalk: 'Tap to speak',
    listening: 'Listening — it translates when you pause…',
    stop: 'Stop',
    startLive: 'Start live interpretation',
    stopLive: 'Stop live interpretation',
    liveHint: 'Keeps listening and adds a translated line after each sentence, like subtitles. Wear earphones and turn on "Read aloud" to hear it as you go.',
    autoSpeak: 'Read aloud',
    typeHere: 'Type or paste to translate',
    translate: 'Translate',
    phrases: 'Phrases',
    show: 'Show them',
    clear: 'Clear',
    noRec: "This browser can't do speech recognition (the Android app and some browsers can't). Type instead, or open in iPhone Safari or desktop Chrome.",
    noVoice: (l: string) => `This device has no ${l} voice, so translations can be read but not played.`,
    demo: 'Demo',
    phrasebook: 'Phrasebook',
    close: 'Close',
    copy: 'Copy',
    copied: 'Copied',
    retry: 'Translation failed — tap to retry',
    scenes: { basic: 'Basics', way: 'Getting around', food: 'Food & shopping', help: 'Help' } as Record<Phrase['scene'], string>,
    empty: 'No translations yet. Tap a microphone below, or type.',
    listeningCloud: 'Listening — pause to translate, or tap again to send now',
    cloudOn: 'Speech translation: Alibaba Cloud Model Studio · Qwen LiveTranslate',
    cloudFail: 'Speech translation failed — tap that line to retry',
    noMic: "Can't access the microphone here (needs https and mic permission) — type instead.",
  },
};

const LANGS: TLang[] = ['cmn', 'yue', 'en'];
const uid = () => Math.random().toString(36).slice(2, 10);

export default function TranslateTab({ lang, cloud = false }: { lang: Lang; cloud?: boolean }) {
  const s = T[lang];
  const nm = (l: TLang) => TLANG_NAME[l][lang];
  const [mode, setMode] = useState<'talk' | 'live'>('talk');
  const [a, setA] = useState<TLang>(lang === 'en' ? 'en' : 'cmn');
  const [b, setB] = useState<TLang>('yue');
  const [items, setItems] = useState<Item[]>([]);
  const [listening, setListening] = useState<'' | 'a' | 'b' | 'live'>('');
  const [interim, setInterim] = useState('');
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [liveSpeak, setLiveSpeak] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [big, setBig] = useState<{ text: string; sub?: string; l: TLang } | null>(null);
  const [scene, setScene] = useState<Phrase['scene']>('basic');
  const [canRec, setCanRec] = useState(true);
  const [, setVoicesReady] = useState(0);
  const [copied, setCopied] = useState('');

  const recRef = useRef<ReturnType<typeof createRecognition>>(null);
  const vadRef = useRef<VadRecorder | null>(null);
  const audioRef = useRef(new Map<string, string>());
  const [level, setLevel] = useState(0);
  const liveOn = useRef(false);
  const paused = useRef(false);
  const listRef = useRef<HTMLDivElement>(null);
  const liveSpeakRef = useRef(false);
  liveSpeakRef.current = liveSpeak;

  useEffect(() => {
    setItems(load());
    setCanRec(cloud ? recorderSupported() : recognitionSupported());
    setCloudTts(cloud);
    if (typeof speechSynthesis !== 'undefined') {
      const on = () => setVoicesReady((n) => n + 1);
      speechSynthesis.addEventListener?.('voiceschanged', on);
      return () => speechSynthesis.removeEventListener?.('voiceschanged', on);
    }
  }, [cloud]);
  useEffect(() => () => stopAll(), []); // 离开页面时停掉麦克风和朗读
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [items.length, interim]);

  const update = (id: string, patch: Partial<Item>) =>
    setItems((list) => {
      const next = list.map((x) => (x.id === id ? { ...x, ...patch } : x));
      save(next);
      return next;
    });

  async function translate(src: string, from: TLang, to: TLang, opts: { speak?: boolean; retryId?: string } = {}) {
    const id = opts.retryId ?? uid();
    if (!opts.retryId)
      setItems((list) => {
        const next = [...list, { id, from, to, src }];
        save(next);
        return next;
      });
    else update(id, { failed: false, out: undefined });
    let out = '';
    let demo = false;
    try {
      const r = await fetch('/api/translate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: src, from, to }) });
      const j = (await r.json()) as { text?: string; engine?: string; demo?: boolean; error?: string };
      if (!r.ok || !j.text) throw new Error(j.error);
      out = j.text;
      demo = Boolean(j.demo);
      update(id, { out: j.text, engine: j.engine, demo: j.demo });
    } catch {
      update(id, { failed: true });
      return;
    }
    if (!opts.speak || demo) return;
    try {
      // 同声传译时先停麦克风再朗读，免得把译文又录进去
      if (liveOn.current) {
        paused.current = true;
        recRef.current?.abort();
      }
      await speak(out, to);
    } catch (e) {
      console.warn('speak failed', e);
    } finally {
      if (liveOn.current && paused.current) {
        paused.current = false;
        startLive(true);
      }
    }
  }

  function stopAll() {
    liveOn.current = false;
    recRef.current?.abort();
    recRef.current = null;
    vadRef.current?.stop();
    vadRef.current = null;
    setLevel(0);
    setListening('');
    setInterim('');
    stopSpeaking();
  }

  /** 云端语音翻译（阿里云百炼）：一句录音 → 原文 + 译文 */
  async function interpretSeg(b64: string, from: TLang, to: TLang, opts: { speak?: boolean; retryId?: string } = {}) {
    const id = opts.retryId ?? uid();
    audioRef.current!.set(id, b64);
    if (!opts.retryId)
      setItems((list) => {
        const next = [...list, { id, from, to, src: '…', audio: true }];
        save(next);
        return next;
      });
    else update(id, { failed: false, out: undefined });
    let out = '';
    try {
      const r = await fetch('/api/interpret', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ audio: b64, from, to }) });
      const j = (await r.json()) as { src?: string; out?: string; error?: string };
      if (!r.ok || !j.out) throw new Error(j.error || 'empty');
      out = j.out;
      update(id, { src: j.src || '🎤', out, engine: 'dashscope' });
      audioRef.current!.delete(id);
    } catch (e) {
      update(id, { failed: true, src: '🎤' });
      setError(e instanceof Error && e.message !== 'empty' ? e.message : s.cloudFail);
      return;
    }
    if (!opts.speak) return;
    vadRef.current?.pause(true);
    await speak(out, to).catch(() => {});
    vadRef.current?.pause(false);
  }

  function startVad(continuous: boolean, from: TLang, to: TLang, side: 'a' | 'b' | 'live', speakIt: () => boolean) {
    stopAll();
    setError('');
    const v = new VadRecorder({
      continuous,
      onSegment: (b64) => interpretSeg(b64, from, to, { speak: speakIt() }),
      onLevel: (l) => setLevel(l),
      onError: (code) => {
        setError(REC_ERROR[code === 'unsupported' ? 'language-not-supported' : code]?.[lang] ?? code);
        setListening('');
      },
      onStop: () => {
        if (vadRef.current === v) vadRef.current = null;
        setListening('');
        setLevel(0);
      },
    });
    vadRef.current = v;
    setListening(side);
    v.start();
  }

  /** 对话模式：说一句，翻一句 */
  function talk(side: 'a' | 'b') {
    if (cloud) {
      if (listening === side) return vadRef.current?.finish();
      const from = side === 'a' ? a : b;
      const to = side === 'a' ? b : a;
      return startVad(false, from, to, side, () => autoSpeak);
    }
    if (listening) {
      const same = listening === side;
      recRef.current?.stop();
      if (same) return;
    }
    setError('');
    stopSpeaking();
    const from = side === 'a' ? a : b;
    const to = side === 'a' ? b : a;
    const rec = createRecognition(from, false);
    if (!rec) return setCanRec(false);
    recRef.current = rec;
    let finalText = '';
    rec.onresult = (e) => {
      let tmp = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalText += r[0].transcript;
        else tmp += r[0].transcript;
      }
      setInterim(finalText + tmp);
    };
    rec.onerror = (e) => setError(REC_ERROR[e.error]?.[lang] ?? `${e.error}`);
    rec.onend = () => {
      setListening('');
      setInterim('');
      if (finalText.trim()) translate(finalText.trim(), from, to, { speak: autoSpeak });
    };
    setListening(side);
    rec.start();
  }

  /** 同声传译：一直听，每说完一句就出一句 */
  function startLive(resume = false) {
    if (cloud && !resume) return startVad(true, a, b, 'live', () => liveSpeakRef.current === true);
    if (!resume) {
      setError('');
      stopSpeaking();
    }
    const rec = createRecognition(a, true);
    if (!rec) return setCanRec(false);
    recRef.current = rec;
    liveOn.current = true;
    rec.onresult = (e) => {
      let tmp = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) {
          const seg = r[0].transcript.trim();
          if (seg) translate(seg, a, b, { speak: liveSpeakRef.current === true });
        } else tmp += r[0].transcript;
      }
      setInterim(tmp);
    };
    rec.onerror = (e) => {
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      setError(REC_ERROR[e.error]?.[lang] ?? `${e.error}`);
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed' || e.error === 'network' || e.error === 'audio-capture') {
        liveOn.current = false;
      }
    };
    rec.onend = () => {
      setInterim('');
      // 浏览器一段时间没声音会自己停，同声传译还开着就接着听
      if (liveOn.current && !paused.current) {
        try {
          rec.start();
        } catch {
          startLive(true);
        }
      } else if (!liveOn.current) setListening('');
    };
    setListening('live');
    rec.start();
  }

  function swap() {
    stopAll();
    setA(b);
    setB(a);
  }

  function submitText() {
    const v = text.trim();
    if (!v) return;
    setText('');
    translate(v, a, b, { speak: mode === 'talk' && autoSpeak });
  }

  const langSelect = (value: TLang, set: (l: TLang) => void, other: TLang) => (
    <select
      className="lang-select"
      value={value}
      onChange={(e) => {
        stopAll();
        const v = e.target.value as TLang;
        if (v === other) swap();
        else set(v);
      }}
    >
      {LANGS.map((l) => (
        <option key={l} value={l}>
          {nm(l)}
        </option>
      ))}
    </select>
  );

  const voiceWarn = [a, b].find((l) => !hasVoice(l));

  return (
    <div className="tr" onPointerDownCapture={unlockAudio}>
      <div className="tr-head">
        <h1 className="page-title">{s.title}</h1>
        <div className="seg big" role="tablist">
          {(['talk', 'live'] as const).map((m) => (
            <button
              key={m}
              role="tab"
              aria-selected={mode === m}
              className={mode === m ? 'on' : ''}
              onClick={() => {
                stopAll();
                setMode(m);
              }}
            >
              {s[m]}
            </button>
          ))}
        </div>
        <div className="tr-langs">
          {langSelect(a, setA, b)}
          <button className="icon-btn" onClick={swap} aria-label="swap">
            <IconSwap />
          </button>
          {langSelect(b, setB, a)}
        </div>
      </div>

      {!canRec && <p className="tr-note">{cloud ? s.noMic : s.noRec}</p>}
      {cloud && canRec && <p className="tr-engine">{s.cloudOn}</p>}
      {voiceWarn && <p className="tr-note">{s.noVoice(nm(voiceWarn))}</p>}
      {error && <p className="tr-note err">{error}</p>}

      <details className="tr-phrases">
        <summary>{s.phrasebook}</summary>
        <div className="chips" style={{ marginBottom: 8 }}>
          {(Object.keys(s.scenes) as Phrase['scene'][]).map((k) => (
            <button key={k} className={`chip small ${scene === k ? 'on' : ''}`} onClick={() => setScene(k)}>
              {s.scenes[k]}
            </button>
          ))}
        </div>
        {PHRASES.filter((p) => p.scene === scene).map((p) => (
          <div key={p.id} className="phrase">
            <div className="phrase-main" onClick={() => setBig({ text: p[b], sub: p[a], l: b })}>
              <b lang={b === 'en' ? 'en' : b === 'yue' ? 'zh-HK' : 'zh-CN'}>{p[b]}</b>
              <span>{p[a]}</span>
            </div>
            <button className="icon-btn" onClick={() => speak(p[b], b)} aria-label={`play ${nm(b)}`}>
              <IconSpeaker />
            </button>
          </div>
        ))}
      </details>

      <div className="tr-list" ref={listRef}>
        {!items.length && !interim && <p className="muted" style={{ textAlign: 'center', padding: '18px 8px' }}>{s.empty}</p>}
        {items.map((it) => (
          <div key={it.id} className={`tr-item ${it.from === a ? 'mine' : 'theirs'}`}>
            <div className="tr-src">
              <span className="tr-tag">{nm(it.from)}</span> {it.src}
            </div>
            {it.failed ? (
              <button
                className="linkish"
                onClick={() => {
                  const b64 = audioRef.current!.get(it.id);
                  if (it.audio && b64) interpretSeg(b64, it.from, it.to, { retryId: it.id });
                  else if (!it.audio) translate(it.src, it.from, it.to, { retryId: it.id });
                }}
              >
                {s.retry}
              </button>
            ) : it.out ? (
              <>
                <div className="tr-out" lang={it.to === 'en' ? 'en' : it.to === 'yue' ? 'zh-HK' : 'zh-CN'}>
                  {it.out}
                  {it.demo && <span className="badge demo" style={{ marginLeft: 6 }}>{s.demo}</span>}
                </div>
                <div className="tr-acts">
                  <button className="icon-btn" onClick={() => speak(it.out!, it.to)} aria-label={`play ${nm(it.to)}`}>
                    <IconSpeaker />
                  </button>
                  <button className="btn small ghost" onClick={() => setBig({ text: it.out!, sub: it.src, l: it.to })}>
                    {s.show}
                  </button>
                  <button
                    className="btn small ghost"
                    onClick={async () => {
                      await navigator.clipboard?.writeText(it.out!).catch(() => {});
                      setCopied(it.id);
                      setTimeout(() => setCopied(''), 1200);
                    }}
                  >
                    {copied === it.id ? s.copied : s.copy}
                  </button>
                </div>
              </>
            ) : (
              <div className="tr-out pending"><span className="spin" /></div>
            )}
          </div>
        ))}
        {interim && <div className="tr-item live-interim">{interim}</div>}
        {items.length > 0 && (
          <button
            className="linkish"
            style={{ alignSelf: 'center', marginTop: 4 }}
            onClick={() => {
              stopAll();
              setItems([]);
              save([]);
            }}
          >
            {s.clear}
          </button>
        )}
      </div>

      <div className="tr-dock">
        {mode === 'talk' ? (
          <>
            <div className="tr-mics">
              {(['a', 'b'] as const).map((side) => {
                const l = side === 'a' ? a : b;
                const on = listening === side;
                return (
                  <button key={side} className={`mic ${side} ${on ? 'on' : ''}`} disabled={!canRec} onClick={() => talk(side)} aria-pressed={on}>
                    <IconMic />
                    <span>
                      <b>{side === 'a' ? s.me : s.them}</b> · {nm(l)}
                    </span>
                    <small>{on ? (cloud ? s.listeningCloud : s.listening) : s.tapToTalk}</small>
                    {on && cloud && <i className="lvl" style={{ transform: `scaleX(${0.15 + level * 0.85})` }} />}
                  </button>
                );
              })}
            </div>
            <label className="tr-toggle">
              <input type="checkbox" checked={autoSpeak} onChange={(e) => setAutoSpeak(e.target.checked)} /> {s.autoSpeak}
            </label>
          </>
        ) : (
          <>
            {listening !== 'live' && <p className="muted" style={{ fontSize: 13, margin: 0 }}>{s.liveHint}</p>}
            <button className={`mic live ${listening === 'live' ? 'on' : ''}`} disabled={!canRec} onClick={() => (listening === 'live' ? stopAll() : startLive())}>
              <IconMic />
              <span>
                <b>{listening === 'live' ? s.stopLive : s.startLive}</b> · {nm(a)} → {nm(b)}
              </span>
              {listening === 'live' && <small>{s.listening}</small>}
              {listening === 'live' && cloud && <i className="lvl" style={{ transform: `scaleX(${0.15 + level * 0.85})` }} />}
            </button>
            <label className="tr-toggle">
              <input type="checkbox" checked={liveSpeak} onChange={(e) => setLiveSpeak(e.target.checked)} /> {s.autoSpeak}
            </label>
          </>
        )}
        <form
          className="tr-type"
          onSubmit={(e) => {
            e.preventDefault();
            submitText();
          }}
        >
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder={`${s.typeHere}（${nm(a)} → ${nm(b)}）`} />
          <button className="btn small" disabled={!text.trim()}>
            {s.translate}
          </button>
        </form>
      </div>

      {big && (
        <div className="tr-big" onClick={() => setBig(null)} role="dialog">
          <div className="tr-big-card" onClick={(e) => e.stopPropagation()}>
            <p className="tr-big-text" lang={big.l === 'en' ? 'en' : big.l === 'yue' ? 'zh-HK' : 'zh-CN'}>{big.text}</p>
            {big.sub && <p className="muted">{big.sub}</p>}
            <div className="row" style={{ gap: 8, justifyContent: 'center' }}>
              <button className="btn" onClick={() => speak(big.text, big.l)}>
                <IconSpeaker /> {nm(big.l)}
              </button>
              <button className="btn ghost" onClick={() => setBig(null)}>
                {s.close}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
