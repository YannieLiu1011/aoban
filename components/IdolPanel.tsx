'use client';

import type { Dict } from '@/lib/i18n';
import { filterIdol, IDOL_ROUTES, IDOL_SHOPS, IDOL_SIGHTS, type IdolGroup, type IdolRoute, type IdolSpot } from '@/lib/idol';
import type { Island } from '@/lib/types';

const GROUP_ZH: Record<IdolGroup, string> = { kpop: '韩娱', cpop: '内娱' };

/** 点「追星」后出现的内容：明星同款路线（可加入行程，带规划好的地图）+ 同款店铺 + 同款景点 */
export default function IdolPanel(props: { t: Dict; groups: IdolGroup[]; islands: Island[]; days: number; picked: string[]; onPick: (ids: string[]) => void }) {
  const { t, groups, islands, picked } = props;
  const fits = (r: IdolRoute) => !islands.length || r.islands.some((i) => islands.includes(i));
  const routes = [...filterIdol(IDOL_ROUTES, groups)].sort((a, b) => Number(fits(b)) - Number(fits(a)));
  const shops = filterIdol(IDOL_SHOPS, groups);
  const sights = filterIdol(IDOL_SIGHTS, groups);
  const toggle = (id: string) => props.onPick(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]);

  return (
    <section className="idol-panel" aria-label={t.idolRoutesTitle}>
      <h3>{t.idolRoutesTitle}</h3>
      <p className="muted">{t.idolRoutesHint}</p>
      {picked.length > props.days && <p className="idol-warn">{t.idolMore(picked.length, props.days)}</p>}

      <div className="idol-routes">
        {routes.map((r) => {
          const on = picked.includes(r.id);
          const spots = r.points.filter((x) => !x.pass);
          return (
            <article key={r.id} className={`idol-route ${on ? 'on' : ''} ${fits(r) ? '' : 'dim'}`}>
              <div className="idol-route-head">
                <div>
                  <div className="idol-meta">
                    <span className={`badge idol-${r.group}`}>{GROUP_ZH[r.group]}</span>
                    {r.islands.map((i) => (
                      <span key={i} className="badge">
                        {t.islandNames[i]}
                      </span>
                    ))}
                    {!fits(r) && <span className="badge">{t.idolOutside}</span>}
                  </div>
                  <h4>{r.title}</h4>
                  <p>{r.summary}</p>
                </div>
                <button className={`btn small ${on ? '' : 'ghost'}`} aria-pressed={on} onClick={() => toggle(r.id)}>
                  {on ? `✓ ${t.idolPicked}` : `+ ${t.idolPick}`}
                </button>
              </div>
              {r.map && (
                <figure className="idol-map">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={r.map} alt={`${r.title} · ${t.idolMap}`} loading="lazy" />
                  <figcaption>{t.idolMap}</figcaption>
                </figure>
              )}
              <details>
                <summary>{t.idolPoints(spots.length)}</summary>
                <ol className="idol-points">
                  {r.points.map((pt, i) => (
                    <li key={i} className={pt.pass ? 'pass' : ''}>
                      <b>{pt.name}</b>
                      {pt.badge && <span className="badge idol-badge">{pt.badge}</span>}
                      {pt.where && <small>位置：{pt.where}</small>}
                      {pt.note && <small>{pt.note}</small>}
                      {pt.kw && <small className="kw">搜图关键词：{pt.kw}</small>}
                    </li>
                  ))}
                </ol>
                {r.tips?.map((tip, i) => (
                  <p key={i} className="idol-tip">
                    💡 {tip}
                  </p>
                ))}
              </details>
            </article>
          );
        })}
      </div>

      <SpotList title={t.idolShops} items={shops} />
      <SpotList title={t.idolSights} items={sights} />
    </section>
  );
}

function SpotList({ title, items }: { title: string; items: IdolSpot[] }) {
  if (!items.length) return null;
  return (
    <details className="idol-spots">
      <summary>
        {title}（{items.length}）
      </summary>
      <ul>
        {items.map((s, i) => (
          <li key={i}>
            <b>{s.name}</b>
            <span className="stars">{s.stars}</span>
            {s.note && <small>{s.note}</small>}
          </li>
        ))}
      </ul>
    </details>
  );
}
