'use client';

import { useEffect, useMemo, useState } from 'react';
import { answerTopics, buildDraft, zhihuCredits } from '@/lib/answer';
import type { Dict } from '@/lib/i18n';
import type { Lang, Plan, Preferences, SuggestedQuestion } from '@/lib/types';
import { isArrived } from '@/lib/types';

type Q = SuggestedQuestion & { topic?: string };

/** 旅行结束：把今天的经历整理成知乎回答，对准正在等人回答的问题，复制后直接去知乎发 */
export default function AnswerSheet(props: { t: Dict; lang: Lang; plan: Plan; prefs: Preferences; dayIdx: number; onClose: () => void }) {
  const { t, plan, prefs } = props;
  const withArrivals = plan.days.map((d, i) => (d.stops.some(isArrived) ? i : -1)).filter((i) => i >= 0);
  const [days, setDays] = useState<number[]>(withArrivals.length ? withArrivals : [props.dayIdx]);
  const [photos, setPhotos] = useState(true);
  const [credits, setCredits] = useState(true);
  const used = useMemo(() => zhihuCredits(plan), [plan]);
  const [questions, setQuestions] = useState<Q[] | null>(null);
  const [picked, setPicked] = useState<Q | null>(null);
  const [text, setText] = useState('');
  const [edited, setEdited] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [copied, setCopied] = useState(false);

  const draft = useMemo(() => buildDraft(plan, prefs, { days: [...days].sort(), question: picked?.title, photoSlots: photos, credits }), [plan, prefs, days, picked, photos, credits]);

  // 选项变了就重新生成草稿（用户手动改过之后不覆盖，除非点「重新生成」）
  useEffect(() => {
    if (!edited) setText(draft.text);
  }, [draft, edited]);

  useEffect(() => {
    const topics = answerTopics(plan, prefs);
    fetch(`/api/answer?topics=${encodeURIComponent(topics.join('|'))}`)
      .then((r) => r.json())
      .then((j: { questions?: Q[] }) => {
        setQuestions(j.questions ?? []);
        if (j.questions?.[0]) setPicked(j.questions[0]);
      })
      .catch(() => setQuestions([]));
  }, [plan, prefs]);

  async function polish() {
    setBusy(true);
    setMsg('');
    try {
      const r = await fetch('/api/answer', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ draft: text, question: picked?.title }) });
      const j = (await r.json()) as { text?: string; unchanged?: boolean; reason?: string };
      if (j.text && !j.unchanged) {
        setText(j.text);
        setEdited(true);
        setMsg(t.ansPolished);
      } else setMsg(j.reason === 'changed-facts' ? t.ansPolishRejected : t.ansPolishDemo);
    } catch {
      setMsg(t.error);
    } finally {
      setBusy(false);
    }
  }

  async function copyAndGo() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setMsg(t.ansCopyFail);
      return;
    }
    const url = picked?.url && /zhihu\.com/.test(picked.url) ? picked.url : 'https://www.zhihu.com/';
    window.open(url, '_blank', 'noopener');
  }

  return (
    <div className="sheet-bg" onClick={props.onClose}>
      <div className="sheet ans" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t.answerTitle}>
        <button className="sheet-x" onClick={props.onClose} aria-label={t.close}>
          ×
        </button>
        <h2 style={{ marginTop: 18 }}>{t.answerTitle}</h2>
        <p className="muted" style={{ margin: '0 0 12px' }}>{t.answerSub}</p>

        <div className="ans-loop" aria-label={t.ansLoopTitle}>
          <div>
            <b>{used.length}</b>
            <span>{t.ansLoopRead}</span>
          </div>
          <i aria-hidden>→</i>
          <div>
            <b>{draft.arrived}</b>
            <span>{t.ansLoopGo}</span>
          </div>
          <i aria-hidden>→</i>
          <div>
            <b>{draft.facts}</b>
            <span>{t.ansLoopGive}</span>
          </div>
        </div>

        {!draft.arrived && <p className="tr-note">{t.ansNoArrivals}</p>}

        {plan.days.length > 1 && (
          <div className="ans-block">
            <h4>{t.ansDays}</h4>
            <div className="chips">
              {plan.days.map((_, i) => {
                const on = days.includes(i);
                return (
                  <button
                    key={i}
                    className={`chip small ${on ? 'on' : ''}`}
                    aria-pressed={on}
                    onClick={() => {
                      setEdited(false);
                      setDays(on ? (days.length > 1 ? days.filter((x) => x !== i) : days) : [...days, i]);
                    }}
                  >
                    {t.dayN(i + 1)}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="ans-block">
          <h4>{t.ansPickQ}</h4>
          {!questions && <span className="spin" />}
          {questions && !questions.length && <p className="muted">{t.ansNoQ}</p>}
          <div className="ans-qs">
            {questions?.map((q) => (
              <label key={q.title} className={`ans-q ${picked?.title === q.title ? 'on' : ''}`}>
                <input
                  type="radio"
                  name="ans-q"
                  checked={picked?.title === q.title}
                  onChange={() => {
                    setEdited(false);
                    setPicked(q);
                  }}
                />
                <span>
                  {q.title}
                  <span className="ans-q-meta">
                    {q.kind === 'hot' ? (
                      <span className="badge hot">{t.ansHotQ}{q.heat ? ` · ${t.insVotes(q.heat)}` : ''}</span>
                    ) : (
                      <span className="badge experience">{t.ansWaitingQ}</span>
                    )}
                    {q.demo && <span className="badge demo">{t.demoTag}</span>}
                  </span>
                </span>
              </label>
            ))}
            {questions && questions.length > 0 && (
              <label className={`ans-q ${!picked ? 'on' : ''}`}>
                <input
                  type="radio"
                  name="ans-q"
                  checked={!picked}
                  onChange={() => {
                    setEdited(false);
                    setPicked(null);
                  }}
                />
                <span>{t.ansNoQuestion}</span>
              </label>
            )}
          </div>
        </div>

        <div className="ans-block">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <h4 style={{ margin: 0 }}>{t.ansDraft}</h4>
            <label className="tr-toggle">
              <input
                type="checkbox"
                checked={photos}
                onChange={(e) => {
                  setEdited(false);
                  setPhotos(e.target.checked);
                }}
              />{' '}
              {t.ansPhotos}
            </label>
          </div>
          {used.length > 0 && (
            <label className="tr-toggle" style={{ marginTop: 6, display: 'block' }}>
              <input
                type="checkbox"
                checked={credits}
                onChange={(e) => {
                  setEdited(false);
                  setCredits(e.target.checked);
                }}
              />{' '}
              {t.ansCredits(used.length)}
            </label>
          )}
          <textarea
            className="ans-text"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setEdited(true);
            }}
            rows={14}
            lang="zh-CN"
          />
          <div className="row" style={{ gap: 8, marginTop: 8 }}>
            <button className="btn small ghost" disabled={busy} onClick={polish}>
              {busy ? <span className="spin" /> : t.ansPolish}
            </button>
            {edited && (
              <button className="btn small ghost" onClick={() => setEdited(false)}>
                {t.ansReset}
              </button>
            )}
          </div>
          {msg && <p className="muted" style={{ marginTop: 6 }}>{msg}</p>}
        </div>

        <button className="btn ans-go" onClick={copyAndGo}>
          {copied ? t.ansCopied : picked ? t.ansCopyGo : t.ansCopyGoHome}
        </button>
        <p className="muted" style={{ marginTop: 8, fontSize: 12.5 }}>{t.ansTip}</p>
      </div>
    </div>
  );
}
