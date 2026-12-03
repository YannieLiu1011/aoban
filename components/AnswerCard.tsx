'use client';

import { Fragment } from 'react';
import { KEY_NUM } from '@/lib/summary';
import type { AnswerCard as Card } from '@/lib/types';

/** 金额、时间、时长加粗高亮，一眼能看到 */
function hl(text: string) {
  const parts = text.split(KEY_NUM);
  return parts.map((p, i) => (i % 2 ? <mark key={i}>{p}</mark> : <Fragment key={i}>{p}</Fragment>));
}

/** 回答要点卡：结论 + 图标要点 + 注意事项 */
export default function AnswerCard({ card, compact = false }: { card: Card; compact?: boolean }) {
  return (
    <div className={`acard ${compact ? 'compact' : ''}`}>
      <p className="acard-head">{hl(card.headline)}</p>
      {card.points.length > 0 && (
        <ul className="acard-points">
          {card.points.map((p, i) => (
            <li key={i}>
              <span className="acard-ic" aria-hidden>
                {p.icon}
              </span>
              <span className="acard-tx">
                <b>{p.title}</b>
                <span>{hl(p.text)}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      {card.warn && (
        <div className="acard-warn">
          <span aria-hidden>⚠️</span>
          <span>{hl(card.warn)}</span>
        </div>
      )}
    </div>
  );
}
