'use client';

import { useState } from 'react';
import type { Dict } from '@/lib/i18n';
import type { Lang, SavedAnswer } from '@/lib/types';
import AnswerCard from './AnswerCard';
import Markdown, { stripMarkdown } from './Markdown';
import Sources from './Sources';

/** 我的收藏：助手回答里有用的信息，随时翻出来看。只保存在这台手机的浏览器里 */
export default function SavedSheet(props: {
  t: Dict;
  lang: Lang;
  items: SavedAnswer[];
  onDelete: (id: string) => void;
  onCopied: () => void;
  onClose: () => void;
}) {
  const { t, lang, items } = props;
  const [q, setQ] = useState('');
  const when = (iso: string) => new Date(iso).toLocaleDateString(lang === 'en' ? 'en-GB' : 'zh-CN', { month: 'short', day: 'numeric' });
  const shown = q.trim() ? items.filter((x) => `${x.question}${x.text}`.includes(q.trim())) : items;
  return (
    <div className="sheet-bg" onClick={props.onClose}>
      <div className="sheet saved-sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t.savedTitle}>
        <button className="sheet-x" onClick={props.onClose} aria-label={t.close}>
          ×
        </button>
        <h2 style={{ marginTop: 18, marginBottom: 2 }}>⭐ {t.savedTitle}</h2>
        <p className="muted" style={{ marginTop: 0 }}>{t.savedNote}</p>
        {items.length > 3 && <input className="saved-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.savedSearch} aria-label={t.savedSearch} />}
        {!items.length && (
          <div className="saved-empty">
            <div className="saved-empty-ic">☆</div>
            <b>{t.savedEmpty}</b>
            <p>{t.savedEmptySub}</p>
          </div>
        )}
        <ul className="saved-list">
          {shown.map((x) => (
            <li key={x.id} className="saved-item">
              <div className="saved-q">
                <span className="saved-qmark">Q</span>
                <b>{x.question || t.untitled}</b>
                <span className="saved-date">{when(x.at)}</span>
              </div>
              {x.card ? <AnswerCard card={x.card} compact /> : <div className="saved-text"><Markdown text={x.text} /></div>}
              {x.card && (
                <details className="full-ans">
                  <summary>{t.fullAnswer}</summary>
                  <Markdown text={x.text} />
                </details>
              )}
              {x.sources && x.sources.length > 0 && (
                <div className="saved-srcs">
                  <Sources t={t} sources={x.sources} />
                </div>
              )}
              <div className="saved-actions">
                <button
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(`${x.question}\n${stripMarkdown(x.text)}`);
                      props.onCopied();
                    } catch {
                      /* 忽略 */
                    }
                  }}
                >
                  {t.copy}
                </button>
                <button className="del" onClick={() => props.onDelete(x.id)}>
                  {t.unsave}
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
