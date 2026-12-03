'use client';

import { useEffect, useRef, useState } from 'react';
import type { Dict } from '@/lib/i18n';
import { ALIASES, findPlaces } from '@/lib/places';
import type { ChatMessage, Lang, Plan, SuggestedQuestion } from '@/lib/types';
import Markdown, { stripMarkdown } from './Markdown';
import AnswerCard from './AnswerCard';
import { summarize } from '@/lib/summary';
import { FAQS, type Faq } from '@/lib/faq';

const FAQ_CATS: { cat: Faq['cat']; icon: string }[] = [
  { cat: '过关', icon: '🛂' },
  { cat: '交通', icon: '🚌' },
  { cat: '花钱', icon: '💰' },
  { cat: '安全', icon: '🛡' },
  { cat: '规矩', icon: '🚭' },
  { cat: '玩', icon: '🎡' },
];
const ROUTE_QS = ['从关闸到大三巴怎么去？', '从威尼斯人到大三巴怎么去？', '大三巴附近吃什么？'];
import { Mascot, TileArt } from './art';
import Sources from './Sources';

/** 回答里说「避开 / 别去 X」的地方，不推荐加到计划 */
function avoided(text: string, names: string[]): boolean {
  return names.some((n) => {
    let i = text.indexOf(n);
    let seen = false;
    while (i >= 0) {
      seen = true;
      if (!/(避开|别去|不要去|不建议|绕开)[^。；\n]{0,10}$/.test(text.slice(Math.max(0, i - 12), i))) return false;
      i = text.indexOf(n, i + 1);
    }
    return seen;
  });
}

export default function ChatTab(props: {
  t: Dict;
  lang: Lang;
  plan: Plan | null;
  onAddPlace: (name: { zh: string; en: string }) => void;
  messages: ChatMessage[];
  busy: boolean;
  suggestions: SuggestedQuestion[];
  onSend: (text: string) => void;
  onViewPlan: () => void;
  onNew: () => void;
  /** 已收藏的消息 id */
  savedIds: string[];
  onToggleSave: (m: ChatMessage, question: string) => void;
  onOpenSaved: () => void;
  onCopied: () => void;
}) {
  const { t, messages, busy } = props;
  const [text, setText] = useState('');
  const inPlan = new Set(props.plan?.days.flatMap((d) => d.stops.map((s) => s.placeId)) ?? []);
  const [added, setAdded] = useState<string[]>([]);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, busy]);

  const submit = (q: string) => {
    if (!q.trim() || busy) return;
    props.onSend(q.trim());
    setText('');
  };

  return (
    <>
      <div className="chat-head">
        <h1 className="page-title">{t.tabChat}</h1>
        <div className="row">
          <button className="btn small ghost saved-btn" onClick={props.onOpenSaved}>
            ⭐ {t.savedTitle}
            {props.savedIds.length > 0 && <span className="count">{props.savedIds.length}</span>}
          </button>
          <button className="btn small ghost" disabled={!messages.length || busy} onClick={props.onNew}>
            {t.newChat}
          </button>
        </div>
      </div>
      <div className="msgs" style={{ paddingBottom: props.suggestions.length || messages.length ? 150 : 110 }} aria-live="polite">
        <div className="chat-hello">
          <TileArt wide glyph="square" tint="#E8EFFA" label="" />
          <div>{t.chatHello}</div>
        </div>
        {!messages.length && props.lang === 'zh' && (
          <section className="faq">
            <h2 className="faq-title">
              📋 游客常见问题<small>点一下就能看答案，不联网也准确</small>
            </h2>
            <div className="faq-grid">
              {FAQ_CATS.map(({ cat, icon }) => {
                const qs = FAQS.filter((f) => f.cat === cat);
                if (!qs.length) return null;
                return (
                  <div key={cat} className="faq-group">
                    <b>
                      <span aria-hidden>{icon}</span> {cat}
                    </b>
                    {qs.map((f) => (
                      <button key={f.id} onClick={() => submit(f.q)}>
                        {f.q}
                      </button>
                    ))}
                  </div>
                );
              })}
              <div className="faq-group">
                <b>
                  <span aria-hidden>🧭</span> 路线和吃
                </b>
                {ROUTE_QS.map((q) => (
                  <button key={q} onClick={() => submit(q)}>
                    {q}
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}
        {messages.map((m, mi) => {
          // 长回答压成要点卡；完整回答收在下面，需要时展开
          const card = m.role === 'assistant' && !m.planChanged ? (m.card ?? (m.text.length > 140 ? summarize(m.text) : null)) : null;
          const question = [...messages.slice(0, mi)].reverse().find((x) => x.role === 'user')?.text ?? '';
          const saved = props.savedIds.includes(m.id);
          return (
          <div key={m.id} className={`msg-row ${m.role}`}>
            {m.role === 'assistant' && <Mascot size={30} />}
            <div className={`msg ${m.role} ${card ? 'has-card' : ''}`}>
              {m.role === 'assistant' ? (
                card ? (
                  <>
                    <AnswerCard card={card} />
                    <details className="full-ans">
                      <summary>{t.fullAnswer}</summary>
                      <Markdown text={m.text} />
                    </details>
                  </>
                ) : (
                  <Markdown text={m.text} />
                )
              ) : (
                m.text
              )}
              {m.role === 'assistant' && !m.planChanged && props.plan && (() => {
                const places = findPlaces(m.text).filter((p) => !inPlan.has(p.id) && !avoided(m.text, [p.name.zh, ...(ALIASES[p.id] ?? [])])).slice(0, 4);
                if (!places.length) return null;
                return (
                  <div className="msg-places">
                    <span className="muted">{t.mentioned}</span>
                    {places.map((p) => (
                      <button
                        key={p.id}
                        className="chip small"
                        disabled={added.includes(p.id) || props.busy}
                        onClick={() => {
                          setAdded((x) => [...x, p.id]);
                          props.onAddPlace(p.name);
                        }}
                      >
                        {added.includes(p.id) ? '✓ ' : '+ '}
                        {p.name[props.lang]}
                      </button>
                    ))}
                  </div>
                );
              })()}
              {m.planChanged && (
                <div className="changed">
                  ✓ {t.planUpdated}
                  <button className="btn small ghost" onClick={props.onViewPlan}>
                    {t.viewPlan}
                  </button>
                </div>
              )}
              {m.sources && m.sources.length > 0 && (
                <div className="srcs">
                  <Sources t={t} sources={m.sources} />
                </div>
              )}
              {m.role === 'assistant' && (
                <div className="msg-actions">
                  <button className={`fav ${saved ? 'on' : ''}`} aria-pressed={saved} onClick={() => props.onToggleSave({ ...m, card: card ?? undefined }, question)}>
                    {saved ? `★ ${t.saved}` : `☆ ${t.save}`}
                  </button>
                  <button
                    className="copy"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(stripMarkdown(m.text));
                        props.onCopied();
                      } catch {
                        /* 浏览器不允许时忽略 */
                      }
                    }}
                  >
                    {t.copy}
                  </button>
                </div>
              )}
            </div>
          </div>
          );
        })}
        {busy && (
          <div className="msg-row assistant">
            <Mascot size={30} />
            <div className="msg assistant muted">
              <span className="spin" /> {t.thinking}
            </div>
          </div>
        )}
        <div ref={end} className="end-anchor" />
      </div>

      <div className="composer">
        <div className="composer-inner">
          {(messages.length > 0 || props.suggestions.length > 0) && (
            <div className="suggest" aria-label={t.suggested}>
              {props.suggestions.map((s) => (
                <button key={s.title} onClick={() => submit(s.title)}>
                  {s.title}
                </button>
              ))}
              {messages.length > 0 &&
                props.lang === 'zh' &&
                FAQS.filter((f) => !messages.some((m) => m.text === f.q)).map((f) => (
                  <button key={f.id} className="faq-chip" onClick={() => submit(f.q)}>
                    {f.q}
                  </button>
                ))}
            </div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit(text);
            }}
          >
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder={t.chatPlaceholder} maxLength={500} aria-label={t.chatPlaceholder} />
            <button className="btn small" disabled={busy || !text.trim()}>
              {t.send}
            </button>
          </form>
        </div>
      </div>
    </>
  );
}
