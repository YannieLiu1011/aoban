'use client';

import { useEffect, useState } from 'react';
import type { Dict } from '@/lib/i18n';
import type { Lang, Place } from '@/lib/types';
import { PlaceCover } from './art';

interface HotItem {
  id: string;
  name: { zh: string; en: string };
  area: Place['area'];
  kind: Place['kind'];
  count: number;
  score: number;
  samples: { title: string; url: string }[];
  blurb: { zh: string; en: string };
}

/** 发现页：知乎上最多人推荐的景点 / 餐厅排行（排名是真实的先后顺序，所以用编号） */
export default function HotList({ t, lang, onAdd }: { t: Dict; lang: Lang; onAdd: (name: { zh: string; en: string }) => void }) {
  const [data, setData] = useState<{ sights: HotItem[]; eats: HotItem[]; demo: boolean } | null>(null);
  const [kind, setKind] = useState<'sights' | 'eats'>('sights');
  const [added, setAdded] = useState<string[]>([]);
  useEffect(() => {
    fetch('/api/popular')
      .then((r) => r.json())
      .then(setData)
      .catch(() => setData({ sights: [], eats: [], demo: true }));
  }, []);
  const list = data?.[kind] ?? [];
  return (
    <>
      <h2 className="section-title" style={{ marginTop: 10 }}>
        {t.hotTitle}
      </h2>
      <p className="section-sub">
        {t.hotSub}
        {data?.demo && (
          <>
            {' '}
            <span className="badge demo">{t.demo}</span>
          </>
        )}
      </p>
      <div className="seg" role="tablist">
        {(['sights', 'eats'] as const).map((k) => (
          <button key={k} role="tab" aria-selected={kind === k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>
            {k === 'sights' ? t.hotSights : t.hotEats}
          </button>
        ))}
      </div>
      {!data && <div className="card muted"><span className="spin" /></div>}
      <ol className="hot-list">
        {list.map((h, i) => (
          <li key={h.id}>
            <span className="rank">{i + 1}</span>
            <PlaceCover placeId={h.id} area={h.area} label="" />
            <div className="hot-body">
              <b>{h.name[lang]}</b>
              <span className="muted">{h.blurb[lang]}</span>
              <span className="hot-meta">
                <span className="hot-count">🔥 {t.hotCount(h.count)}</span>
                {h.samples[0] && (
                  <a href={h.samples[0].url} target="_blank" rel="noreferrer">
                    {t.seePosts}
                  </a>
                )}
              </span>
            </div>
            <button
              className="btn small ghost"
              disabled={added.includes(h.id)}
              onClick={() => {
                setAdded((x) => [...x, h.id]);
                onAdd(h.name);
              }}
            >
              {added.includes(h.id) ? t.added : t.addToPlan}
            </button>
          </li>
        ))}
      </ol>
    </>
  );
}
