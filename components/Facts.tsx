'use client';

import { useEffect, useState } from 'react';
import type { Dict } from '@/lib/i18n';
import type { Lang } from '@/lib/types';

export interface OfficialFact {
  title: string;
  summary: string;
  url: string;
  site: string;
  publishedAt?: string;
  fetchedAt: string;
  hotel?: boolean;
}
export type FactTopic = 'smoking' | 'shuttle' | 'typhoon' | 'money' | 'emergency';
export type Facts = Record<FactTopic, { official: OfficialFact | null; fallback: FactFallback }>;
export type FactFallback = { zh: string; en: string; url?: string; verified?: boolean; checkedAt?: string; sources?: { title: string; url: string }[] };

let shared: Promise<Facts | null> | null = null;
/** 整个应用共用一次请求 */
export function useFacts(): Facts | null {
  const [facts, setFacts] = useState<Facts | null>(null);
  useEffect(() => {
    shared ??= fetch('/api/facts')
      .then((r) => (r.ok ? (r.json() as Promise<Facts>) : null))
      .catch(() => null);
    shared.then(setFacts);
  }, []);
  return facts;
}

const day = (iso?: string) => (iso ? iso.slice(0, 10) : '');

/** 一条实用信息：有官方实时结果就显示官方摘要和来源，否则显示团队核对过的资料和出处 */
export function FactBody({ t, lang, fact, fallback }: { t: Dict; lang: Lang; fact?: OfficialFact | null; fallback: FactFallback }) {
  if (fact) {
    return (
      <>
        <p>{fact.summary}</p>
        <p className="fact-src">
          <span className="badge official">{fact.hotel ? t.hotelSite : t.official}</span>{' '}
          <a href={fact.url} target="_blank" rel="noreferrer">
            {fact.site}
          </a>
          {fact.publishedAt ? `，${t.publishedOn} ${day(fact.publishedAt)}` : ''}
          {`，${t.fetchedOn} ${day(fact.fetchedAt)}`}
        </p>
        <details className="srclist">
          <summary>{t.teamNote}</summary>
          <p style={{ margin: '4px 0 0' }}>{fallback[lang]}</p>
          <SourceLinks fallback={fallback} />
        </details>
      </>
    );
  }
  return (
    <>
      <p>{fallback[lang]}</p>
      {(fallback.sources?.length || fallback.url) && (
        <div className="fact-src">
          <SourceLinks fallback={fallback} />
        </div>
      )}
    </>
  );
}

function SourceLinks({ fallback }: { fallback: FactFallback }) {
  const list = fallback.sources?.length ? fallback.sources : fallback.url ? [{ title: fallback.url.replace(/^https?:\/\//, ''), url: fallback.url }] : [];
  return (
    <ul className="fact-links">
      {list.map((s) => (
        <li key={s.url}>
          <a href={s.url} target="_blank" rel="noreferrer">
            {s.title}
          </a>
        </li>
      ))}
    </ul>
  );
}
