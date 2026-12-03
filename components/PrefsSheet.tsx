'use client';

import { useState } from 'react';
import type { Dict } from '@/lib/i18n';
import type { Lang, Preferences } from '@/lib/types';
import { TileArt } from './art';
import PrefsForm from './PrefsForm';

export { ALL_TAGS } from './PrefsForm';

/** 重新选偏好：分级标签（追星 / 出游 / 美食 / 拍照）、天数、口岸、预算、游玩地点 → 按新偏好重新生成 */
export default function PrefsSheet(props: { t: Dict; lang: Lang; prefs: Preferences; busy: boolean; onApply: (p: Preferences) => void; onClose: () => void }) {
  const { t, lang } = props;
  const [p, setP] = useState<Preferences>(props.prefs);
  return (
    <div className="sheet-bg" onClick={props.onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t.prefsTitle}>
        <button className="sheet-x" onClick={props.onClose} aria-label={t.close}>
          ×
        </button>
        <div className="sheet-art">
          <TileArt wide glyph="square" tint="#E8EFFA" label="" />
        </div>
        <h2>{t.prefsTitle}</h2>
        <PrefsForm t={t} lang={lang} p={p} onChange={setP} />
        <p className="muted">{t.prefsSub}</p>
        <div className="sheet-actions">
          <button className="btn" disabled={props.busy} onClick={() => props.onApply(p)}>
            {props.busy ? <span className="spin" /> : t.regenWithPrefs}
          </button>
          <button className="btn ghost" style={{ border: 0 }} onClick={props.onClose}>
            {t.cancel}
          </button>
        </div>
      </div>
    </div>
  );
}
