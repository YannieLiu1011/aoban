'use client';

import type { Dict } from '@/lib/i18n';
import type { Lang, PlanStop } from '@/lib/types';

/** 到下一站怎么走：步行 / 打车 / 巴士 / 发财车，附按预算给的建议（在哪里打车、大概多少钱）；发财车收班时显示提醒，并能跳到发现页看时刻表 */
export default function LegLine({ t, lang, transport, onShuttleInfo }: { t: Dict; lang: Lang; transport: NonNullable<PlanStop['transport']>; onShuttleInfo?: () => void }) {
  const mode = transport.mode ?? 'taxi';
  const showLink = onShuttleInfo && (mode === 'shuttle' || transport.warn);
  return (
    <div className={`leg ${mode}`}>
      <span>{transport[lang]}</span>
      {transport.advice && <span className="leg-advice">💡 {transport.advice[lang]}</span>}
      {transport.warn && <span className="leg-warn">⚠ {transport.warn[lang]}</span>}
      {showLink && (
        <button className="linkish" onClick={onShuttleInfo}>
          {t.shuttleTimes}
        </button>
      )}
    </div>
  );
}
