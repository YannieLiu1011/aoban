'use client';

import { useEffect, useRef, useState } from 'react';
import type { Dict } from '@/lib/i18n';
import { placeById } from '@/lib/places';
import { portById } from '@/lib/places';
import type { Lang, Plan, PlanStop, Preferences } from '@/lib/types';
import { isArrived, mapMatches } from '@/lib/types';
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

const ISLAND_OF: Record<string, 'peninsula' | 'taipa' | 'coloane'> = {
  'peninsula-center': 'peninsula',
  'peninsula-south': 'peninsula',
  'peninsula-east': 'peninsula',
  taipa: 'taipa',
  cotai: 'taipa',
  coloane: 'coloane',
};
const ISLAND_SHORT = { peninsula: { zh: '半岛', en: 'Peninsula' }, taipa: { zh: '氹仔', en: 'Taipa' }, coloane: { zh: '路环', en: 'Coloane' } };
/** 当天按顺序去了哪几个岛，例如「半岛 → 氹仔」 */
function dayIslands(stops: PlanStop[], lang: Lang): string {
  const seq: string[] = [];
  for (const s of stops) {
    const area = s.area ?? (s.placeId ? placeById(s.placeId)?.area : undefined);
    const isl = area && ISLAND_OF[area];
    if (isl && seq[seq.length - 1] !== isl) seq.push(isl);
  }
  const uniq = seq.filter((x, i) => seq.indexOf(x) === i);
  return uniq.map((x) => ISLAND_SHORT[x as keyof typeof ISLAND_SHORT][lang]).join(' → ');
}
const countStops = (stops: PlanStop[]) => stops.filter((s) => !s.meal && !s.port && !s.fixed).length;
/** 「家庭出行 · 带老人｜带老人慢游线（少爬坡…）」→ 主标题 + 副标题 */
function dayTitle(title: string): { main: string; sub: string } {
  const [a, ...rest] = title.split('｜');
  if (!rest.length) return { main: a, sub: '' };
  const r = rest.join('｜');
  const m = r.match(/^(.*?)[（(](.*)[）)]$/);
  return m ? { main: m[1].trim(), sub: `${a.trim()} · ${m[2].trim()}` } : { main: r.trim(), sub: a.trim() };
}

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
  // 自动生成路线图用：景点编号、用餐标「餐」、口岸标「起 / 终」
  const pins: MapPin[] = current.stops
    .map((s, i) => ({ s, i, n: numbered[i] }))
    .filter(({ s, n }) => (n > 0 || s.port || s.meal) && s.lat !== undefined && s.lng !== undefined)
    .map(({ s, i, n }) => ({
      n,
      lat: s.lat!,
      lng: s.lng!,
      name: s.port ? L(s.name).replace(/^(从|回到)|出发$/g, '') : L(s.name).replace(/^(午餐|晚餐|早餐|小吃|傍晚|晚上)(（可选）)?\s*[：:·]\s*/, ''),
      night: s.start >= '18:30',
      port: s.port ? (i === 0 ? 'start' : 'end') : undefined,
      meal: !s.port && n === 0 && Boolean(s.meal),
    }));
  const exactMap = mapMatches(current);
  const mapSrcs = exactMap ? [...(current.mapImages ?? []), ...(current.mapImage ? [current.mapImage] : [])] : [];

  const updateStops = (stops: PlanStop[], recompute = true) =>
    props.onEdit({ ...plan, days: plan.days.map((x, i) => (i === d ? { ...x, stops } : x)) }, recompute);
  const move = (i: number, dir: -1 | 1) => {
    const stops = [...current.stops];
    const j = i + dir;
    if (j < 0 || j >= stops.length) return;
    [stops[i], stops[j]] = [stops[j], stops[i]];
    updateStops(stops);
  };


  return (
    <>
      <div className="plan-head">
        <h1 className="page-title">{t.tabPlan}</h1>
        <span className="plan-count">{lang === 'en' ? `${plan.days.length} days in Macau` : `澳门 ${plan.days.length} 天`}</span>
      </div>

      {plan.offline ? (
        <div className="plan-banner offline">📴 {t.offlineBanner}</div>
      ) : plan.curated ? (
        <div className="plan-banner">🗺️ {t.curatedBanner(plan.curated)}</div>
      ) : null}

      {/* 功能区：四个入口排成 2×2，图标 + 名称 + 一句话说明 */}
      <section className="tools" aria-label={t.toolsTitle}>
        {props.onAnswer && (
          <button className="tool zh" onClick={props.onAnswer}>
            <span className="tool-ic">知</span>
            <span className="tool-tx">
              <b>{t.answerBtn}</b>
              <small>{t.toolAnswerSub}</small>
            </span>
          </button>
        )}
        <button className="tool" disabled={Boolean(busy)} onClick={props.onImportFavorites}>
          <span className="tool-ic">📚</span>
          <span className="tool-tx">
            <b>{t.importFav}</b>
            <small>{t.toolFavSub}</small>
          </span>
        </button>
        <button className="tool" disabled={Boolean(busy)} onClick={() => fileRef.current?.click()}>
          <span className="tool-ic">{busy === 'pdf' ? <span className="spin" /> : '🧾'}</span>
          <span className="tool-tx">
            <b>{t.importPdf}</b>
            <small>{t.toolPdfSub}</small>
          </span>
        </button>
        <button className="tool" onClick={props.onEditPrefs}>
          <span className="tool-ic">🎯</span>
          <span className="tool-tx">
            <b>{t.prefsEdit}</b>
            <small>{t.toolPrefsSub}</small>
          </span>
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
      </section>

      <button className="prefs-bar" onClick={props.onEditPrefs} aria-label={t.prefsEdit}>
        <span className="prefs-label">{t.myPrefs}</span>
        <span className="prefs-tags">
          {props.prefs.tags.length ? orderedTags(props.prefs.tags).map((tag) => <span key={tag} className="badge experience">{t.tags[tag]}</span>) : <span className="muted">{t.prefsNone}</span>}
          {props.prefs.budget && <span className="badge">{t.budgetOpts[props.prefs.budget]}</span>}
          {props.prefs.islands?.map((i) => <span key={i} className="badge">{t.islandNames[i]}</span>)}
          {props.prefs.startPort && <span className="badge">{`${t.startShort}·${portById(props.prefs.startPort)?.name[lang]}`}</span>}
          {props.prefs.endPort && <span className="badge">{`${t.endShort}·${portById(props.prefs.endPort)?.name[lang]}`}</span>}
        </span>
        <span className="prefs-edit" aria-hidden>›</span>
      </button>

      {/* 出行清单：放在顶部，折叠成一行进度，点开勾选 */}
      <details className="checklist-card">
        <summary>
          <span className="cl-ic" aria-hidden>🎒</span>
          <span className="cl-tx">
            <b>{t.checklist}</b>
            <small>{t.checklistProgress(plan.checklist.filter((c) => c.done).length, plan.checklist.length)}</small>
          </span>
          <span className="cl-bar" aria-hidden>
            <i style={{ width: `${plan.checklist.length ? Math.round((plan.checklist.filter((c) => c.done).length / plan.checklist.length) * 100) : 0}%` }} />
          </span>
        </summary>
        <div className="cl-items">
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
      </details>

      {/* 天数切换：等宽分段，每格只放「第 N 天 + 去哪几个岛」，长标题放到下面的路线卡里 */}
      <div className={`daytabs n${Math.min(plan.days.length, 4)}`} role="tablist">
        {plan.days.map((x, i) => (
          <button key={x.id} role="tab" aria-selected={i === d} className={i === d ? 'active' : ''} onClick={() => setDay(i)}>
            <b>{t.dayN(i + 1)}</b>
            <small>{dayIslands(x.stops, lang) || t.stopsN(countStops(x.stops))}</small>
          </button>
        ))}
      </div>

      <div className="plan-grid">
        <div>
          <section className="day-hero">
            <span className="day-kicker">{t.dayOverview}</span>
            <h2>{dayTitle(L(current.title)).main}</h2>
            {dayTitle(L(current.title)).sub && <p>{dayTitle(L(current.title)).sub}</p>}
            <div className="day-meta">
              <span>📍 {t.stopsN(n)}</span>
              {dayIslands(current.stops, lang) && <span>🧭 {dayIslands(current.stops, lang)}</span>}
            </div>
          </section>

          {mapSrcs.length > 0 ? (
            <section className="route-gallery">
              <h3>
                🗺️ {t.mapsTitle}
                <small>{t.mapTapHint}</small>
              </h3>
              <div className={`route-imgs ${mapSrcs.length > 1 ? 'multi' : ''}`}>
                {mapSrcs.map((src, k) => (
                  <a key={src} href={src} target="_blank" rel="noreferrer">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={src} alt={`${L(current.title)} · ${t.idolMap} ${k + 1}`} loading={k ? 'lazy' : 'eager'} />
                  </a>
                ))}
              </div>
            </section>
          ) : (
            pins.length > 0 && (
              <section className="route-gallery gen">
                <h3>
                  🧭 {t.genMapTitle}
                  <small>{t.genMapSub}</small>
                </h3>
                <div className="gen-map">
                  <MacauMap pins={pins} lang={lang} />
                </div>
                <ol className="gen-legend">
                  {pins.map((p, k) => (
                    <li key={k} className={p.port ? `port ${p.port}` : p.meal ? 'meal' : p.night ? 'night' : ''}>
                      <span className="dot">{p.port ? (p.port === 'start' ? (lang === 'en' ? 'S' : '起') : lang === 'en' ? 'E' : '终') : p.meal ? (lang === 'en' ? '🍴' : '餐') : p.n}</span>
                      <span className="nm">{p.name}</span>
                    </li>
                  ))}
                </ol>
              </section>
            )
          )}

          {!!current.advice?.length && (
            <div className="day-advice">
              <b>🚕 {t.dayAdvice}</b>
              <ul>
                {current.advice.map((a, k) => {
                  const txt = L(a);
                  const m = txt.match(/^(.{2,14}?)[：:](.+)$/);
                  return <li key={k}>{m ? <><b>{m[1].replace(/小提示$/, '')}</b>：{m[2]}</> : txt}</li>;
                })}
              </ul>
            </div>
          )}

          <div className="timeline">
            {current.stops.map((s, i) => {
              const night = s.start >= '18:30';
              const place = s.placeId ? placeById(s.placeId) : undefined;
              return (
                <div key={s.id} className={`stop ${s.meal ? 'meal' : ''} ${night ? 'night' : ''} ${s.fixed ? 'fixed' : ''} ${s.port ? 'port' : ''}`}>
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
                        {isArrived(s) && (
                          <div className="fb">
                            <div className="fb-head">
                              <b>✓ {t.arrivedDone}</b> {t.fbPrompt}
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
                          {!s.fixed && (
                            <button className={isArrived(s) ? 'done' : ''} aria-pressed={isArrived(s)} onClick={() => props.onArrive(d, s.id)}>
                              {isArrived(s) ? `✓ ${t.arrivedDone}` : t.arrived}
                            </button>
                          )}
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

      </div>
    </>
  );
}
