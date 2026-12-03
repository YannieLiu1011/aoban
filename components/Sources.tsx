'use client';

import type { Dict } from '@/lib/i18n';
import type { Source } from '@/lib/types';

/** 出处列表：区分「游客经验」「官方信息」「知识库」等，示例数据单独标注 */
export default function Sources({ t, sources, open = false }: { t: Dict; sources: Source[]; open?: boolean }) {
  if (!sources.length) return null;
  return (
    <details className="srclist" open={open}>
      <summary>
        {t.sources} · {sources.length}
      </summary>
      <ul>
        {sources.map((s, i) => (
          <li key={i}>
            <span className={`badge ${s.kind}`}>{t.kind[s.kind] ?? s.kind}</span>{' '}
            {s.demo && <span className="badge demo">{t.demo}</span>}{' '}
            {s.url ? (
              <a href={s.url} target="_blank" rel="noreferrer">
                {s.title}
              </a>
            ) : (
              s.title
            )}
          </li>
        ))}
      </ul>
    </details>
  );
}
