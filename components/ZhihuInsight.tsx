'use client';

import { useState } from 'react';
import type { Dict } from '@/lib/i18n';
import type { Insight } from '@/lib/insight';

const FROM_LABEL = (t: Dict, from?: Insight['summaryFrom']) =>
  from === 'zhida' ? t.insFromZhida : from === 'excerpt' ? t.insFromExcerpt : t.insFromLocal;

/** 卡片标题下的避坑标签：点一下展开原句和知乎出处 */
export function WarnChips({ t, insight }: { t: Dict; insight?: Insight }) {
  const [open, setOpen] = useState<number | null>(null);
  if (!insight?.warns.length) return null;
  const w = open !== null ? insight.warns[open] : null;
  return (
    <div className="warns">
      <div className="warn-chips">
        {insight.warns.map((x, i) => (
          <button key={i} className={`warn-chip ${x.tag === '最佳时间' ? 'good' : ''} ${open === i ? 'on' : ''}`} aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>
            {x.tag === '最佳时间' ? '⏰' : '⚠'} {x.tag}
          </button>
        ))}
      </div>
      {w && (
        <p className="warn-quote">
          “{w.text}”
          {w.url ? (
            <a href={w.url} target="_blank" rel="noopener noreferrer">
              {t.insOriginal}
            </a>
          ) : (
            <span className="muted"> · {t.insFromLocal}</span>
          )}
        </p>
      )}
    </div>
  );
}

/** 「知乎怎么说」：点开才查（用知乎直答总结，额度少），显示总结 + 避坑 + 高赞出处 */
export function InsightButton({ t, name, offline, onLoaded }: { t: Dict; name: string; offline?: boolean; onLoaded?: (x: Insight) => void }) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<Insight | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (!next || data || busy) return;
    setBusy(true);
    setErr(false);
    try {
      const r = await fetch(`/api/insight?name=${encodeURIComponent(name)}${offline ? '&offline=1' : ''}`, { signal: AbortSignal.timeout(15_000) });
      const j = (await r.json()) as { insight?: Insight };
      if (!j.insight) throw new Error();
      setData(j.insight);
      onLoaded?.(j.insight);
    } catch {
      setErr(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="insight">
      <button className={`insight-btn ${open ? 'on' : ''}`} aria-expanded={open} onClick={toggle}>
        <span className="zh-logo" aria-hidden>
          知
        </span>
        {t.insTitle}
        <span className="chev" aria-hidden>
          {open ? '▴' : '▾'}
        </span>
      </button>
      {open && (
        <div className="insight-panel">
          {busy && (
            <p className="muted">
              <span className="spin" /> {t.insLoading}
            </p>
          )}
          {err && <p className="muted">{t.insError}</p>}
          {data && (
            <>
              {data.summary && (
                <div className="ins-summary">
                  <span className={`badge ${data.summaryFrom === 'zhida' ? 'experience' : ''}`}>{FROM_LABEL(t, data.summaryFrom)}</span>
                  <p>{data.summary}</p>
                </div>
              )}
              {data.warns.length > 0 && (
                <ul className="ins-warns">
                  {data.warns.map((w, i) => (
                    <li key={i}>
                      <b>{w.tag}</b> {w.text}
                      {w.url && (
                        <a href={w.url} target="_blank" rel="noopener noreferrer">
                          {t.insOriginal}
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {data.sources.length > 0 && (
                <div className="ins-sources">
                  <span className="muted">{t.insSources}</span>
                  {data.sources.map((s) => (
                    <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer">
                      <b>{s.title}</b>
                      <small>
                        {s.author ? `${s.author} · ` : ''}
                        {s.votes ? t.insVotes(s.votes) : ''}
                        {s.demo ? ` · ${t.demoTag}` : ''}
                      </small>
                    </a>
                  ))}
                </div>
              )}
              {data.demo && <p className="muted ins-note">{t.insLocalNote}</p>}
            </>
          )}
        </div>
      )}
    </div>
  );
}
