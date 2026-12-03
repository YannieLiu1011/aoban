'use client';

import { useEffect, useState } from 'react';
import type { Dict } from '@/lib/i18n';
import type { Lang } from '@/lib/types';
import { TileArt } from './art';

interface Guide {
  title: string;
  url: string;
  excerpt: string;
  author?: string;
  votes?: number;
  demo?: boolean;
  places: { zh: string; en: string }[];
}

export type GuideRequest = { kind: 'favorites' } | { kind: 'picks'; guides: Guide[] } | { kind: 'paste'; text: string };

/** 「攻略变行程」：我的知乎收藏 / 知乎攻略精选 / 粘贴攻略 */
export default function GuidesSheet(props: {
  t: Dict;
  lang: Lang;
  busy: boolean;
  favMode: 'user' | 'owner' | 'demo';
  onSubmit: (r: GuideRequest) => void;
  onClose: () => void;
}) {
  const { t, lang, busy } = props;
  const [guides, setGuides] = useState<Guide[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [text, setText] = useState('');

  useEffect(() => {
    fetch('/api/guides')
      .then((r) => r.json())
      .then((d) => setGuides(d.items ?? []))
      .catch(() => setGuides([]));
  }, []);

  const favHint = props.favMode === 'user' ? t.gFavUser : props.favMode === 'owner' ? t.gFavOwner : t.gFavDemo;

  return (
    <div className="sheet-bg" onClick={props.onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t.gTitle}>
        <button className="sheet-x" onClick={props.onClose} aria-label={t.close}>
          ×
        </button>
        <div className="sheet-art">
          <TileArt wide glyph="street" tint="#E4F4EE" label="" />
        </div>
        <h2>{t.gTitle}</h2>
        <p className="muted" style={{ marginTop: -6 }}>{t.gSub}</p>

        <div className="card" style={{ marginBottom: 12 }}>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span>
              <b>{t.gFav}</b>
              <br />
              <span className="muted">{favHint}</span>
            </span>
            <button className="btn small" disabled={busy} onClick={() => props.onSubmit({ kind: 'favorites' })}>
              {t.gFavBtn}
            </button>
          </div>
        </div>

        <div className="card" style={{ marginBottom: 12 }}>
          <b>{t.gPicks}</b>
          <p className="muted" style={{ margin: '2px 0 8px' }}>{t.gPicksSub}</p>
          {!guides && <span className="spin" />}
          {guides?.map((g) => {
            const on = picked.includes(g.url);
            return (
              <label key={g.url} className="check" style={{ alignItems: 'flex-start' }}>
                <input
                  type="checkbox"
                  checked={on}
                  onChange={() => setPicked((x) => (on ? x.filter((u) => u !== g.url) : [...x, g.url]))}
                  style={{ marginTop: 3 }}
                />
                <span style={{ flex: 1 }}>
                  <span style={{ fontWeight: 600 }}>{g.title}</span>
                  {g.demo && <span className="badge demo" style={{ marginLeft: 4 }}>{t.demo}</span>}
                  <br />
                  <span className="muted">
                    {g.places.map((p) => p[lang]).join(lang === 'en' ? ', ' : '、')}
                    {g.votes ? (lang === 'en' ? `; ${t.votes(g.votes)}` : `；${t.votes(g.votes)}`) : ''}
                    {g.author ? (lang === 'en' ? `; by ${g.author}` : `；作者 ${g.author}`) : ''}
                  </span>{' '}
                  <a href={g.url} target="_blank" rel="noreferrer" className="muted">↗</a>
                </span>
              </label>
            );
          })}
          <button
            className="btn small"
            style={{ marginTop: 10 }}
            disabled={busy || !picked.length}
            onClick={() =>
              props.onSubmit({ kind: 'picks', guides: (guides ?? []).filter((g) => picked.includes(g.url)) })
            }
          >
            {t.gPicksBtn(picked.length)}
          </button>
        </div>

        <div className="card" style={{ marginBottom: 12 }}>
          <b>{t.gPaste}</b>
          <p className="muted" style={{ margin: '2px 0 8px' }}>{t.gPasteSub}</p>
          <textarea
            className="note-input"
            style={{ minHeight: 96, resize: 'vertical' }}
            value={text}
            maxLength={20000}
            placeholder={t.gPastePh}
            onChange={(e) => setText(e.target.value)}
          />
          <button className="btn small" style={{ marginTop: 8 }} disabled={busy || !text.trim()} onClick={() => props.onSubmit({ kind: 'paste', text })}>
            {t.gPasteBtn}
          </button>
        </div>

        <button className="btn ghost" style={{ width: '100%' }} onClick={props.onClose}>
          {busy ? <span className="spin" /> : t.close}
        </button>
      </div>
    </div>
  );
}
