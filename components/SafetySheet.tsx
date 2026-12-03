'use client';

import { useState } from 'react';
import knowledge from '@/data/knowledge.json';
import type { Dict } from '@/lib/i18n';
import type { Lang } from '@/lib/types';
import { TileArt } from './art';
import { useFacts } from './Facts';

export default function SafetySheet(props: { t: Dict; lang: Lang; safe: boolean; onToggle: (on: boolean) => void; onClose: () => void }) {
  const { t, lang } = props;
  const [msg, setMsg] = useState('');
  const official = useFacts()?.emergency.official;

  const shareLocation = () => {
    if (!navigator.geolocation) return setMsg(t.locFailed);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { longitude, latitude } = pos.coords;
        const link = `https://uri.amap.com/marker?position=${longitude.toFixed(6)},${latitude.toFixed(6)}&coordinate=wgs84&name=${encodeURIComponent(lang === 'en' ? 'I am here' : '我在这里')}`;
        const text = `${lang === 'en' ? 'My current location' : '我现在的位置'}：${link}`;
        try {
          await navigator.clipboard.writeText(text);
          setMsg(t.locCopied);
        } catch {
          setMsg(text);
        }
      },
      () => setMsg(t.locFailed),
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  };

  return (
    <div className="sheet-bg" onClick={props.onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t.sosTitle}>
        <button className="sheet-x" onClick={props.onClose} aria-label={t.close}>
          ×
        </button>
        <div className="sheet-art">
          <TileArt wide glyph="lighthouse" tint="#FBE8E6" label="" />
        </div>
        <h2>{t.sosTitle}</h2>

        <div className="card" style={{ marginBottom: 12 }}>
          <label className="switch">
            <span>
              <b>{t.safetyToggle}</b>
              <br />
              <span className="muted">{t.safetyDesc}</span>
            </span>
            <input type="checkbox" checked={props.safe} onChange={(e) => props.onToggle(e.target.checked)} />
          </label>
        </div>

        <div className="card" style={{ marginBottom: 12 }}>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <b>{t.emergency}</b>
            {!official && !knowledge.emergency.verified && <span className="badge demo">{t.unverified}</span>}
          </div>
          {knowledge.emergency.items.map((e) => (
            <div key={e.number} className="tel">
              <span>{e.label[lang]}</span>
              <a href={`tel:${e.number.split('/')[0].replace(/\s/g, '')}`}>{e.number}</a>
            </div>
          ))}
          <p className="muted" style={{ fontSize: 13, margin: '8px 0 0' }}>{knowledge.emergency.note[lang]}</p>
          {!official && (
            <div className="fact-src">
              <span className="badge checked">{t.checkedOn(knowledge.emergency.checkedAt.slice(0, 7))}</span>
              <ul className="fact-links">
                {knowledge.emergency.sources.map((s) => (
                  <li key={s.url}>
                    <a href={s.url} target="_blank" rel="noreferrer">{s.title}</a>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {official && (
            <p className="fact-src">
              <span className="badge official">{t.official}</span>{' '}
              <a href={official.url} target="_blank" rel="noreferrer">
                {official.site}
              </a>
              ，{t.liveChecked}
            </p>
          )}
          <button className="btn" style={{ width: '100%', marginTop: 12, background: 'var(--shutter)' }} onClick={shareLocation}>
            {t.shareLoc}
          </button>
          {msg && <p className="muted" style={{ marginBottom: 0, wordBreak: 'break-all' }}>{msg}</p>}
        </div>

        <div className="card" style={{ marginBottom: 12 }}>
          <b>{t.nightTips}</b>
          <ul className="tips">
            {knowledge.nightSafety.tips.map((tip) => (
              <li key={tip.zh}>· {tip[lang]}</li>
            ))}
          </ul>
        </div>

        <button className="btn ghost" style={{ width: '100%' }} onClick={props.onClose}>
          {t.close}
        </button>
      </div>
    </div>
  );
}
