'use client';

import type { Dict } from '@/lib/i18n';
import type { ChatMessage, Lang } from '@/lib/types';

export interface ChatSession {
  id: string;
  title: string;
  at: string;
  messages: ChatMessage[];
}

/** 助手的历史对话：继续、删除、全部清空。只保存在这台手机的浏览器里 */
export default function HistorySheet(props: {
  t: Dict;
  lang: Lang;
  sessions: ChatSession[];
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
  onClear: () => void;
  onClose: () => void;
}) {
  const { t, lang, sessions } = props;
  const when = (iso: string) =>
    new Date(iso).toLocaleString(lang === 'en' ? 'en-GB' : 'zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  return (
    <div className="sheet-bg" onClick={props.onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t.history}>
        <button className="sheet-x" onClick={props.onClose} aria-label={t.close}>
          ×
        </button>
        <h2 style={{ marginTop: 18 }}>{t.history}</h2>
        <p className="muted" style={{ marginTop: -4 }}>{t.historyNote}</p>
        {!sessions.length && <div className="card muted">{t.historyEmpty}</div>}
        <ul className="history">
          {sessions.map((h) => (
            <li key={h.id}>
              <button className="history-open" onClick={() => props.onOpen(h.id)}>
                <b>{h.title || t.untitled}</b>
                <span className="muted">
                  {when(h.at)}，{t.msgCount(h.messages.length)}
                </span>
              </button>
              <button className="history-del" aria-label={`${t.remove} ${h.title}`} onClick={() => props.onDelete(h.id)}>
                {t.remove}
              </button>
            </li>
          ))}
        </ul>
        <div className="row" style={{ justifyContent: 'space-between', marginTop: 14 }}>
          {sessions.length > 0 ? (
            <button className="btn small ghost" onClick={props.onClear}>
              {t.clearAll}
            </button>
          ) : (
            <span />
          )}
          <button className="btn small" onClick={props.onClose}>
            {t.close}
          </button>
        </div>
      </div>
    </div>
  );
}
