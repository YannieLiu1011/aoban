'use client';

import { useEffect, useRef, useState } from 'react';
import type { Dict } from '@/lib/i18n';
import { ALIASES, findPlaces } from '@/lib/places';
import type { ChatMessage, Lang, Plan, SuggestedQuestion } from '@/lib/types';
import Markdown, { stripMarkdown } from './Markdown';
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
  onHistory: () => void;
  historyCount: number;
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
          <button className="btn small ghost" onClick={props.onHistory}>
            {t.history}
            {props.historyCount > 0 && <span className="count">{props.historyCount}</span>}
          </button>
          <button className="btn small ghost" disabled={!messages.length || busy} onClick={props.onNew}>
            {t.newChat}
          </button>
        </div>
      </div>
      <div className="msgs" style={{ paddingBottom: props.suggestions.length ? 150 : 110 }} aria-live="polite">
        <div className="chat-hello">
          <TileArt wide glyph="square" tint="#E8EFFA" label="" />
          <div>{t.chatHello}</div>
        </div>
        {messages.map((m) => (
          <div key={m.id} className={`msg-row ${m.role}`}>
            {m.role === 'assistant' && <Mascot size={30} />}
            <div className={`msg ${m.role}`}>
              {m.role === 'assistant' ? <Markdown text={m.text} /> : m.text}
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
              )}
            </div>
          </div>
        ))}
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
          {props.suggestions.length > 0 && (
            <div className="suggest" aria-label={t.suggested}>
              {props.suggestions.map((s) => (
                <button key={s.title} onClick={() => submit(s.title)}>
                  {s.title}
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
