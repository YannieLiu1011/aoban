'use client';

import { useEffect, useState } from 'react';
import knowledge from '@/data/knowledge.json';
import type { Dict } from '@/lib/i18n';
import { placeById } from '@/lib/places';
import type { Lang, Plan, PlanStop } from '@/lib/types';
import { isArrived } from '@/lib/types';
import { meters, type NavTarget } from '@/lib/nav';
import LegLine from './LegLine';
import { PlaceCover, TileArt } from './art';
import { useLocation } from './useLocation';

const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const nowMin = () => {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
};

interface InstallEvent extends Event {
  prompt: () => Promise<void>;
}

/** 「今天」：旅途中最常看的一屏 —— 现在在哪、下一站去哪、怎么走 */
export default function TodayTab(props: {
  t: Dict;
  lang: Lang;
  plan: Plan | null;
  safe: boolean;
  dayIdx: number;
  onDay: (i: number) => void;
  onSafety: () => void;
  onOpenPlan: () => void;
  onGenerate: () => void;
  onNav: (t: NavTarget) => void;
  onArrive: (dayIdx: number, stopId: string) => void;
  onShuttleInfo?: () => void;
  onAnswer?: () => void;
  busy: boolean;
}) {
  const { t, lang, plan, safe } = props;
  const L = (x: { zh: string; en: string }) => x[lang];
  const [minute, setMinute] = useState(nowMin());
  const [install, setInstall] = useState<InstallEvent | null>(null);
  const [showInstall, setShowInstall] = useState(false);
  const [wantLoc, setWantLoc] = useState(false);
  const loc = useLocation(wantLoc);

  useEffect(() => {
    const id = setInterval(() => setMinute(nowMin()), 30_000);
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstall(e as InstallEvent);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    let dismissed = false;
    try {
      dismissed = localStorage.getItem('aoban.installDismissed') === '1';
    } catch {
      /* 忽略 */
    }
    const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
    setShowInstall(!dismissed && !standalone);
    return () => {
      clearInterval(id);
      window.removeEventListener('beforeinstallprompt', onPrompt);
    };
  }, []);

  const dismissInstall = () => {
    setShowInstall(false);
    try {
      localStorage.setItem('aoban.installDismissed', '1');
    } catch {
      /* 忽略 */
    }
  };

  if (!plan || !plan.days.length) {
    return (
      <div className="empty">
        <TileArt wide glyph="lighthouse" tint="#E8EFFA" label="" />
        <h2>{t.todayNoPlan}</h2>
        <p>{t.todayNoPlanSub}</p>
        <button className="btn" disabled={props.busy} onClick={props.onGenerate}>
          {props.busy ? <span className="spin" /> : t.generate}
        </button>
      </div>
    );
  }

  const d = Math.min(props.dayIdx, plan.days.length - 1);
  const stops = plan.days[d].stops;
  const night = minute >= toMin('18:30') || minute < toMin('05:00');
  // 不看钟点：按打卡进度走。最后一个打过卡的站之后，第一个没打卡的就是「下一站」；
  // 这样头天晚上排第二天的路线，打开也能看到完整的第一站，而不是「今天已结束」
  const lastDone = stops.reduce((k, s, i) => (isArrived(s) ? i : k), -1);
  // 出发口岸不算一站（人已经过关了）
  const focus: PlanStop | undefined = stops.find((s, i) => i > lastDone && !isArrived(s) && !(s.port && i === 0));
  const fi = focus ? stops.indexOf(focus) : -1;
  const later = fi >= 0 ? stops.slice(fi + 1) : [];
  const countable = stops.filter((s) => !s.port && !s.fixed);
  const doneN = countable.filter(isArrived).length;
  const current = lastDone >= 0 ? stops[lastDone] : undefined;
  const distLine = (() => {
    if (!focus || focus.lat === undefined || focus.lng === undefined) return null;
    if (!wantLoc) return <button onClick={() => setWantLoc(true)}>{t.howFar}</button>;
    if (loc.status === 'unsupported') return <span>{t.locUnsupported}</span>;
    if (loc.status === 'denied') return <span>{t.locDenied}</span>;
    if (loc.status !== 'ok') return <span>{t.locating}</span>;
    const m = meters({ lat: loc.lat!, lng: loc.lng! }, { lat: focus.lat, lng: focus.lng });
    const text = m < 1000 ? (lang === 'en' ? `${Math.round(m / 10) * 10} m` : `${Math.round(m / 10) * 10} 米`) : lang === 'en' ? `${(m / 1000).toFixed(1)} km` : `${(m / 1000).toFixed(1)} 公里`;
    // 城市里实际步行路程约为直线距离的 1.3 倍，按每小时 4.5 公里估算
    return <span>{m < 2500 ? t.distWalk(text, Math.max(1, Math.round(((m * 1.3) / 4500) * 60))) : t.distTaxi(text)}</span>;
  })();
  const isIos = typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent);

  return (
    <>
      {safe && night && (
        <div className="night-bar" role="region" aria-label={t.nightBar}>
          <b>🛡 {t.nightBar}</b>
          <div className="row">
            <a className="btn small" href={`tel:${knowledge.emergency.items[0].number}`}>
              {t.nightCall}
            </a>
            <button className="btn small ghost" onClick={props.onSafety}>
              {t.nightShare}
            </button>
          </div>
        </div>
      )}

      <div className="today-head">
        <h1 className="page-title">{t.tabToday}</h1>
        {plan.days.length > 1 && (
          <div className="row" role="radiogroup" aria-label={t.todayWhich}>
            <span className="muted">{t.todayWhich}</span>
            {plan.days.map((_, i) => (
              <button key={i} role="radio" aria-checked={i === d} className={`chip small ${i === d ? 'on' : ''}`} onClick={() => props.onDay(i)}>
                {t.dayN(i + 1)}
              </button>
            ))}
          </div>
        )}
      </div>

      {focus ? (
        <article className="hero-stop">
          <div className="hero-cover">
            <PlaceCover
              wide
              placeId={focus.placeId}
              area={focus.placeId ? placeById(focus.placeId)?.area : undefined}
              kind={focus.meal ? 'meal' : focus.fixed || focus.port ? 'fixed' : undefined}
              label={L(focus.name)}
            />
            <span className="hero-label">{lastDone < 0 ? t.todayFirst : t.todayNext}</span>
            {!!focus.hot && <span className="hot-tag">🔥 {t.hotBadge}</span>}
          </div>
          <div className="hero-body">
            <div className="today-progress" aria-label={t.todayProgress(doneN, countable.length)}>
              <div className="bar">
                <i style={{ width: `${countable.length ? Math.round((doneN / countable.length) * 100) : 0}%` }} />
              </div>
              <span>{t.todayProgress(doneN, countable.length)}</span>
            </div>
            {current && !current.port && (
              <p className="today-prev">
                ✓ {t.arrivedDone} · {L(current.name)}
              </p>
            )}
            <h2>{L(focus.name)}</h2>
            {focus.tips[0] && <p className="hero-tip">{L(focus.tips[1] ?? focus.tips[0])}</p>}
            {distLine && <p className="dist">{distLine}</p>}
            {focus.transport && <LegLine t={t} lang={lang} transport={focus.transport} onShuttleInfo={props.onShuttleInfo} />}
            {focus.reminders
              .filter((r) => r.level === 'safety')
              .map((r) => (
                <div key={r.id} className="rem safety">
                  <span aria-hidden>🛡</span>
                  <span>{L(r.text)}</span>
                </div>
              ))}
            <div className="hero-actions">
              <button className="btn" onClick={() => props.onNav({ name: focus.name.zh, lat: focus.lat, lng: focus.lng })}>
                {t.navigate}
              </button>
              {!focus.fixed && (
                <button className="btn ghost" onClick={() => props.onArrive(d, focus.id)}>
                  {t.arrived}
                </button>
              )}
              <button className="btn ghost" onClick={props.onOpenPlan}>
                {t.details}
              </button>
            </div>
          </div>
        </article>
      ) : (
        <div className="empty">
          <TileArt wide glyph="harbour" tint="#E8EFFA" label="" />
          <h2>{t.todayDone}</h2>
          <p>{t.todayDoneSub}</p>
        </div>
      )}

      {later.length > 0 && (
        <>
          <h2 className="section-title">{t.todayLater}</h2>
          <ol className="later">
            {later.map((s) => (
              <li key={s.id}>
                <span className="later-time">{stops.indexOf(s) - fi}</span>
                <PlaceCover placeId={s.placeId} area={s.placeId ? placeById(s.placeId)?.area : undefined} kind={s.meal ? 'meal' : s.fixed || s.port ? 'fixed' : undefined} label="" />
                <span className="later-name">{L(s.name)}</span>
              </li>
            ))}
          </ol>
        </>
      )}

      {props.onAnswer && plan && (() => {
        const day = plan.days[props.dayIdx];
        const n = day?.stops.filter(isArrived).length ?? 0;
        if (!n) return null;
        return (
          <div className="ans-cta">
            <div>
              <b>{t.ansCtaTitle(n)}</b>
              <p>{t.ansCtaSub}</p>
            </div>
            <button className="btn small zh-answer" onClick={props.onAnswer}>
              {t.answerBtn}
            </button>
          </div>
        );
      })()}

      {showInstall && (
        <div className="install card">
          <b>{t.installTitle}</b>
          <p className="muted">{isIos ? t.installIos : install ? '' : t.installAndroid}</p>
          <div className="row">
            {install && (
              <button
                className="btn small"
                onClick={async () => {
                  await install.prompt();
                  setInstall(null);
                  dismissInstall();
                }}
              >
                {t.installBtn}
              </button>
            )}
            <button className="btn small ghost" onClick={dismissInstall}>
              {t.installLater}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
