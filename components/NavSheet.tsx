'use client';

import type { Dict } from '@/lib/i18n';
import { navUrl, type MapApp, type NavTarget } from '@/lib/nav';
import { TileArt } from './art';

const APPS: { app: MapApp; zh: string; en: string }[] = [
  { app: 'amap', zh: '高德地图', en: 'Amap (Gaode)' },
  { app: 'apple', zh: '苹果地图', en: 'Apple Maps' },
  { app: 'google', zh: '谷歌地图', en: 'Google Maps' },
];

/** 选地图 App，直接开始步行导航；记住上次的选择 */
export default function NavSheet({ t, lang, target, onClose }: { t: Dict; lang: 'zh' | 'en'; target: NavTarget; onClose: () => void }) {
  let last: MapApp | null = null;
  try {
    last = localStorage.getItem('aoban.mapApp') as MapApp | null;
  } catch {
    /* 忽略 */
  }
  const ordered = last ? [...APPS].sort((a, b) => Number(b.app === last) - Number(a.app === last)) : APPS;
  return (
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t.navTitle}>
        <button className="sheet-x" onClick={onClose} aria-label={t.close}>
          ×
        </button>
        <div className="sheet-art">
          <TileArt wide glyph="street" tint="#E8EFFA" label="" />
        </div>
        <h2>{t.navTitle}</h2>
        <p className="muted" style={{ marginTop: -4 }}>
          {t.navTo} {target.name}
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, margin: '14px 0' }}>
          {ordered.map((a, i) => (
            <a
              key={a.app}
              className={`btn ${i === 0 ? '' : 'ghost'}`}
              href={navUrl(a.app, target)}
              target="_blank"
              rel="noreferrer"
              onClick={() => {
                try {
                  localStorage.setItem('aoban.mapApp', a.app);
                } catch {
                  /* 忽略 */
                }
                onClose();
              }}
            >
              {a[lang]}
            </a>
          ))}
        </div>
        <p className="muted">{t.navNote}</p>
        <button className="btn ghost" style={{ width: '100%', border: 0 }} onClick={onClose}>
          {t.close}
        </button>
      </div>
    </div>
  );
}
