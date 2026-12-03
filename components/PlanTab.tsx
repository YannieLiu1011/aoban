'use client';

import { useEffect, useRef, useState } from 'react';
import type { Dict } from '@/lib/i18n';
import { placeById } from '@/lib/places';
import { portById } from '@/lib/places';
import type { Lang, Plan, PlanStop, Preferences } from '@/lib/types';
import LegLine from './LegLine';
import { feedbackFor } from '@/lib/feedback';
import { MacauMap, PlaceCover, TileArt, type MapPin } from './art';
import Sources from './Sources';
import type { NavTarget } from '@/lib/nav';
import { orderedTags } from './PrefsForm';
import type { Insight } from '@/lib/insight';
import { InsightButton, WarnChips } from './ZhihuInsight';

/** 哪些卡片要显示「知乎怎么说」和避坑：真正的地点和餐厅（不含口岸、订单、追星路线里的接驳路段） */
const askable = (s: PlanStop) => !s.port && !s.fixed && !s.idol?.pass && !/^(从|回到)/.test(s.name.zh);


export default function PlanTab(props: {
  t: Dict;
  lang: Lang;
  plan: Plan | null;
  busy: string;
  onGenerate: () => void;
  onImportFavorites: () => void;
  onImportPdf: (f: File) => void;
  onEdit: (p: Plan, recompute?: boolean) => void;
  onNav: (t: NavTarget) => void;
  onArrive: (dayIdx: number, stopId: string) => void;
  onShuttleInfo?: () => void;
  onAnswer?: () => void;
  prefs: Preferences;
  onEditPrefs: () => void;
}) {
  const { t, lang, plan, busy } = props;
  const [day, setDay] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const L = (x: { zh: string; en: string }) => x[lang];

  // 避坑提醒：当天的地点一次查好（知乎搜索，按地点缓存）
  const [warns, setWarns] = useState<Record<string, Insight>>({});
  const curDay = plan?.days[Math.min(day, Math.max(0, (plan?.days.length ?? 1) - 1))];
  const askNames = curDay ? [...new Set(curDay.stops.filter(askable).map((x) => x.name.zh))] : [];
  const askKey = askNames.join('|');
  useEffect(() => {
    const need = askNames.filter((n) => !warns[n]);
    if (!need.length) return;
    const ctrl = new AbortController();
    fetch(`/api/insight?mode=warn&names=${encodeURIComponent(need.join('|'))}${plan?.offline ? '&offline=1' : ''}`, { signal: ctrl.signal })
      .then((r) => r.json())
      .then((j: { items?: Record<string, Insight> }) => j.items && setWarns((w) => ({ ...w, ...j.items })))
      .catch(() => {});
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [askKey, plan?.offline]);

  if (!plan || !plan.days.length) {
    return (
      <div className="empty">
        <TileArt glyph="facade" tint="#E8EFFA" label={t.emptyPlan} />
        <h2>{t.emptyPlan}</h2>
        <p>{t.emptyPlanSub}</p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 300, margin: '0 auto' }}>
          <button className="btn" disabled={Boolean(busy)} onClick={props.onGenerate}>
            {busy === 'plan' ? <span className="spin" /> : t.generate}
          </button>
          <button className="btn ghost" disabled={Boolean(busy)} onClick={props.onImportFavorites}>
            {t.importFav}
          </button>
        </div>
      </div>
    );
  }

  const d = Math.min(day, plan.days.length - 1);
  const current = plan.days[d];

  // 编号只给真正的地点（不含用餐、订单、追星路线里的接驳路段），和示意图上的图钉一一对应
  let n = 0;
  const numbered = current.stops.map((s) => (s.placeId || (s.idol && !s.idol.pass) || (s.curated && !s.meal && s.lat !== undefined) ? ++n : 0));
  const pins: MapPin[] = current.stops
    .map((s, i) => ({ s, n: numbered[i] }))
    .filter(({ s, n }) => n > 0 && s.lat !== undefined && s.lng !== undefined)
    .map(({ s, n }) => ({ n, lat: s.lat!, lng: s.lng!, name: L(s.name), night: s.start >= '18:30' }));

  const updateStops = (stops: PlanStop[], recompute = true) =>
    props.onEdit({ ...plan, days: plan.days.map((x, i) => (i === d ? { ...x, stops } : x)) }, recompute);
  const move = (i: number, dir: -1 | 1) => {
    const stops = [...current.stops];
    const j = i + dir;
    if (j < 0 || j >= stops.length) return;
    [stops[i], stops[j]] = [stops[j], stops[i]];
    updateStops(stops);
  };

  const firstPlace = (dayIdx: number) => plan.days[dayIdx].stops.find((s) => s.placeId);

  return (
    <>
      <div className="plan-head">
        <div>
          <h1 className="page-title">{t.tabPlan}</h1>
          <p className="page-sub" style={{ margin: 0 }}>
            {lang === 'en' ? `${plan.days.length} days in Macau` : `澳门 ${plan.days.length} 天`}
          </p>
        </div>
        <div className="row">
          {props.onAnswer && (
            <button className="btn small zh-answer" onClick={props.onAnswer}>
              {t.answerBtn}
            </button>
          )}
          <button className="btn small ghost" disabled={Boolean(busy)} onClick={props.onImportFavorites}>
            {t.importFav}
          </button>
          <button className="btn small ghost" disabled={Boolean(busy)} onClick={() => fileRef.current?.click()}>
            {busy === 'pdf' ? <span className="spin" /> : t.importPdf}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/pdf"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) props.onImportPdf(f);
              e.target.value = '';
            }}
          />
        </div>
      </div>

      {plan.offline ? (
        <div className="plan-banner offline">📴 {t.offlineBanner}</div>
      ) : plan.curated ? (
        <div className="plan-banner">🗺️ {t.curatedBanner(plan.curated)}</div>
      ) : null}
      <button className="prefs-bar" onClick={props.onEditPrefs} aria-label={t.prefsEdit}>
        <span className="prefs-tags">
          {props.prefs.tags.length ? orderedTags(props.prefs.tags).map((tag) => <span key={tag} className="badge experience">{t.tags[tag]}</span>) : <span className="muted">{t.prefsNone}</span>}
          {props.prefs.budget && <span className="badge">{`${t.budgetTitle}：${t.budgetOpts[props.prefs.budget]}`}</span>}
          {props.prefs.islands?.map((i) => <span key={i} className="badge">{t.islandNames[i]}</span>)}
          {props.prefs.startPort && <span className="badge">{`${t.startShort}：${portById(props.prefs.startPort)?.name[lang]}`}</span>}
          {props.prefs.endPort && <span className="badge">{`${t.endShort}：${portById(props.prefs.endPort)?.name[lang]}`}</span>}
        </span>
        <span className="prefs-edit">{t.prefsEdit}</span>
      </button>

      <div className="daytabs" role="tablist">
        {plan.days.map((x, i) => {
          const fp = firstPlace(i);
          return (
            <button key={x.id} role="tab" aria-selected={i === d} className={i === d ? 'active' : ''} onClick={() => setDay(i)}>
              <PlaceCover placeId={fp?.placeId} area={fp?.placeId ? placeById(fp.placeId)?.area : undefined} label="" />
              <span>
                <b>{t.dayN(i + 1)}</b>
                <small>{L(x.title)}</small>
              </span>
            </button>
          );
        })}
      </div>

      <div className="plan-grid">
        <div>
          {!!current.mapImages?.length && (
            <details className="map-box route-img" open>
              <summary>{t.curatedMaps(current.mapImages.length)}</summary>
              {current.mapImages.map((src) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={src} src={src} alt={`${L(current.title)} · ${t.idolMap}`} loading="lazy" />
              ))}
            </details>
          )}
          {current.mapImage && (
            <details className="map-box route-img" open>
              <summary>{t.routeMapBtn}</summary>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={current.mapImage} alt={`${L(current.title)} · ${t.idolMap}`} loading="lazy" />
            </details>
          )}
          <details className="map-box">
            <summary>{lang === 'en' ? 'Show route map' : '查看当天路线示意图'}</summary>
            <MacauMap pins={pins} lang={lang} />
          </details>

          {!!current.advice?.length && (
            <div className="day-advice">
              <b>🚕 {t.dayAdvice}</b>
              <ul>
                {current.advice.map((a, k) => (
                  <li key={k}>{L(a)}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="timeline">
            {current.stops.map((s, i) => {
              const night = s.start >= '18:30';
              const place = s.placeId ? placeById(s.placeId) : undefined;
              return (
                <div key={s.id} className={`stop ${s.meal ? 'meal' : ''} ${night ? 'night' : ''} ${s.fixed ? 'fixed' : ''}`}>
                  {s.transport && <LegLine t={t} lang={lang} transport={s.transport} onShuttleInfo={props.onShuttleInfo} />}
                  <div className="stop-row">
                    <article className="stop-card">
                      <div className="stop-cover">
                        <PlaceCover wide placeId={s.placeId} area={place?.area} kind={s.meal && !s.placeId ? 'meal' : s.fixed || s.port ? 'fixed' : undefined} label={L(s.name)} />
                        {numbered[i] > 0 && <span className="num">{numbered[i]}</span>}
                        {night && <span className="night-tag">{lang === 'en' ? 'Evening' : '夜间'}</span>}
                        {!!s.hot && <span className="hot-tag">🔥 {t.hotBadge}</span>}
                      </div>
                      <div className="stop-body">
                        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                          <h3>{L(s.name)}</h3>
                          {s.fixed && <span className="badge booking">{t.fixed}</span>}
                        </div>
                        {s.idol && !s.idol.pass && (
                          <div className="idol-line">
                            <span className="badge idol-star">⭐ {s.idol.star}</span>
                            {s.idol.badge && <span className="badge idol-badge">{s.idol.badge}</span>}
                          </div>
                        )}
                        {askable(s) && <WarnChips t={t} insight={warns[s.name.zh]} />}
                        {s.tips.length > 0 && (
                          <ul className="tips">
                            {s.tips.map((tip, k) => (
                              <li key={k}>{L(tip)}</li>
                            ))}
                          </ul>
                        )}
                        {s.reminders.map((r) => (
                          <div key={r.id} className={`rem ${r.level}`}>
                            <span aria-hidden>{r.level === 'safety' ? '🛡' : 'ℹ︎'}</span>
                            <span>{L(r.text)}</span>
                          </div>
                        ))}
                        {askable(s) && (
                          <InsightButton t={t} name={s.name.zh} offline={plan?.offline} onLoaded={(x) => setWarns((w) => ({ ...w, [s.name.zh]: x }))} />
                        )}
                        <Sources t={t} sources={s.sources} />
                        {s.note !== undefined && (
                          <input
                            className="note-input"
                            value={s.note}
                            placeholder={t.notePh}
                            aria-label={t.note}
                            onChange={(e) => updateStops(current.stops.map((x) => (x.id === s.id ? { ...x, note: e.target.value } : x)), false)}
                          />
                        )}
                        {s.arrivedAt && (
                          <div className="fb">
                            <div className="fb-head">
                              <b>✓ {t.arrivedAtLabel(s.arrivedAt)}</b> {t.fbPrompt}
                            </div>
                            <div className="fb-chips">
                              {feedbackFor(s).map((f) => {
                                const on = s.feedback?.includes(f.id) ?? false;
                                return (
                                  <button
                                    key={f.id}
                                    className={on ? 'on' : ''}
                                    aria-pressed={on}
                                    onClick={() =>
                                      updateStops(
                                        current.stops.map((x) =>
                                          x.id === s.id ? { ...x, feedback: on ? (x.feedback ?? []).filter((y) => y !== f.id) : [...(x.feedback ?? []), f.id] } : x,
                                        ),
                                        false,
                                      )
                                    }
                                  >
                                    {f.label[lang]}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                        <div className="stop-actions">
                          {(s.placeId || s.lat !== undefined) && (
                            <button className="primary" onClick={() => props.onNav({ name: s.name.zh, lat: s.lat, lng: s.lng })}>
                              {t.navigate}
                            </button>
                          )}
                          {!s.fixed && <button onClick={() => props.onArrive(d, s.id)}>{t.arrived}</button>}
                          <button onClick={() => move(i, -1)} disabled={i === 0} aria-label={`${t.moveUp} ${L(s.name)}`}>
                            ↑ {t.moveUp}
                          </button>
                          <button onClick={() => move(i, 1)} disabled={i === current.stops.length - 1} aria-label={`${t.moveDown} ${L(s.name)}`}>
                            ↓ {t.moveDown}
                          </button>
                          {s.note === undefined && (
                            <button onClick={() => updateStops(current.stops.map((x) => (x.id === s.id ? { ...x, note: '' } : x)), false)}>{t.note}</button>
                          )}
                          <button onClick={() => updateStops(current.stops.filter((x) => x.id !== s.id))}>{t.remove}</button>
                        </div>
                      </div>
                    </article>
                  </div>
                </div>
              );
            })}
          </div>

          <div style={{ textAlign: 'center', margin: '18px 0 8px' }}>
            <button className="btn small ghost" disabled={Boolean(busy)} onClick={props.onGenerate}>
              {busy === 'plan' ? <span className="spin" /> : t.regenerate}
            </button>
          </div>
        </div>

        <aside className="plan-aside">
          <h2 className="section-title">{t.checklist}</h2>
          <div className="card">
            {plan.checklist.map((c) => (
              <label key={c.id} className={`check ${c.done ? 'done' : ''}`}>
                <input
                  type="checkbox"
                  checked={c.done}
                  onChange={() => props.onEdit({ ...plan, checklist: plan.checklist.map((x) => (x.id === c.id ? { ...x, done: !x.done } : x)) }, false)}
                />
                <span>{L(c.text)}</span>
              </label>
            ))}
          </div>
        </aside>
      </div>
    </>
  );
}
