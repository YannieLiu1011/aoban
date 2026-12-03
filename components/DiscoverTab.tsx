'use client';

import { useEffect, useState } from 'react';
import knowledge from '@/data/knowledge.json';
import type { Dict } from '@/lib/i18n';
import { placeById, PORTS } from '@/lib/places';
import { routesAt, SHUTTLE_SOURCE } from '@/lib/shuttle';
import type { DiscoverItem, Lang, Plan, Preferences } from '@/lib/types';
import { PlaceCover, TileArt, type Glyph } from './art';
import { FactBody, useFacts, type FactFallback, type FactTopic } from './Facts';
import HotList from './HotList';

export type DiscoverSeg = 'spots' | 'now' | 'info';

function Media({ item }: { item: DiscoverItem }) {
  if (item.image) return <img src={item.image} alt="" loading="lazy" referrerPolicy="no-referrer" />;
  const id = item.placeHint?.id;
  if (id) return <PlaceCover wide placeId={id} area={placeById(id)?.area} label="" />;
  const glyph: Glyph = item.kind === 'event' ? 'museum' : 'square';
  return <TileArt wide glyph={glyph} tint={item.kind === 'event' ? '#FDF3DC' : '#E8EFFA'} label="" />;
}

export default function DiscoverTab(props: {
  t: Dict;
  lang: Lang;
  plan: Plan | null;
  prefs: Preferences | null;
  seg: DiscoverSeg;
  onSeg: (s: DiscoverSeg) => void;
  onAsk: (q: string) => void;
  onOpenPlan: (dayIdx?: number) => void;
}) {
  const { t, lang, seg } = props;
  const segs: [DiscoverSeg, string][] = [
    ['spots', t.segSpots],
    ['now', t.nowMacau],
    ['info', t.practical],
  ];
  return (
    <>
      <div className="disc-head">
        <h1 className="page-title">{t.tabDiscover}</h1>
        <div className="seg big" role="tablist">
          {segs.map(([k, label]) => (
            <button key={k} role="tab" aria-selected={seg === k} className={seg === k ? 'on' : ''} onClick={() => props.onSeg(k)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      {seg === 'spots' && <HotList t={t} lang={lang} onAdd={(name) => props.onAsk(lang === 'en' ? `add ${name.en} to my plan` : `把${name.zh}加到计划里`)} />}
      {seg === 'now' && <NowMacau t={t} lang={lang} onAsk={props.onAsk} />}
      {seg === 'info' && <Practical {...props} />}
    </>
  );
}

// ───────────────────────── 此刻澳门 ─────────────────────────

/** 去掉新闻标题后面的「_腾讯新闻」「_湾区_某某」之类的尾巴 */
function cleanTitle(t: string): string {
  const parts = t.split(/\s*[_｜|]\s*|\s+-\s+/);
  return parts[0].length >= 6 ? parts[0] : t;
}
const siteOf = (url?: string) => {
  try {
    return url ? new URL(url).hostname.replace(/^www\./, '') : '';
  } catch {
    return '';
  }
};

/** 从标题和摘要里找活动日期，如「12月5日至2027年1月10日」「11月19日至22日」 */
function eventDates(text: string, lang: Lang, now = new Date()): { label: string; status: 'soon' | 'on' | 'over'; days: number } | null {
  const m =
    text.match(/(?:(\d{4})年)?(\d{1,2})月(\d{1,2})日\S{0,4}?(?:至|到|－|-|—|~|～)\s*(?:(\d{4})年)?(?:(\d{1,2})月)?(\d{1,2})日/) ??
    text.match(/(?:(\d{4})年)?(\d{1,2})月(\d{1,2})日/);
  if (!m) return null;
  const y0 = m[1] ? Number(m[1]) : now.getFullYear();
  const start = new Date(y0, Number(m[2]) - 1, Number(m[3]));
  if (!m[1] && start.getTime() < now.getTime() - 200 * 86400_000) start.setFullYear(y0 + 1);
  let end = start;
  if (m[6]) {
    const ey = m[4] ? Number(m[4]) : start.getFullYear();
    const em = m[5] ? Number(m[5]) - 1 : start.getMonth();
    end = new Date(ey, em, Number(m[6]), 23, 59);
    if (end < start) end.setFullYear(end.getFullYear() + 1);
  } else end = new Date(start.getFullYear(), start.getMonth(), start.getDate(), 23, 59);
  const md = (d: Date) => (lang === 'en' ? `${d.getMonth() + 1}/${d.getDate()}` : `${d.getMonth() + 1}月${d.getDate()}日`);
  const label = end.getTime() - start.getTime() > 86400_000 ? `${md(start)}–${md(end)}` : md(start);
  const days = Math.ceil((start.getTime() - now.getTime()) / 86400_000);
  return { label, status: now < start ? 'soon' : now <= end ? 'on' : 'over', days };
}

function NowMacau({ t, lang, onAsk }: { t: Dict; lang: Lang; onAsk: (q: string) => void }) {
  const [data, setData] = useState<{ hot: DiscoverItem[]; events: DiscoverItem[] } | null>(null);
  const [added, setAdded] = useState<string[]>([]);
  useEffect(() => {
    fetch('/api/discover')
      .then((r) => r.json())
      .then(setData)
      .catch(() => setData({ hot: [], events: [] }));
  }, []);

  const events = (data?.events ?? [])
    .map((e) => ({ e, d: eventDates(`${e.title} ${e.summary}`, lang) }))
    .filter((x) => x.d?.status !== 'over')
    .sort((a, b) => (a.d?.status === 'on' ? -1 : 0) - (b.d?.status === 'on' ? -1 : 0));

  return (
    <>
      <div className="sec-head">
        <h2>{t.eventsTitle}</h2>
        <p>{t.nowMacauSub}</p>
      </div>
      {!data && <div className="card muted"><span className="spin" /></div>}
      {data && !events.length && <div className="card muted">{t.noEvents}</div>}
      <div className="ev-grid">
        {events.map(({ e, d }) => (
          <article key={e.id} className="ev-card">
            <div className="ev-media">
              <Media item={e} />
              {d && (
                <span className={`ev-date ${d.status}`}>
                  {d.status === 'on' ? t.evOn : d.days <= 0 ? t.evToday : t.evIn(d.days)} · {d.label}
                </span>
              )}
            </div>
            <div className="ev-body">
              <h3>{cleanTitle(e.title)}</h3>
              <p className="ev-sum">{e.summary}</p>
              <div className="ev-foot">
                {e.url ? (
                  <a className="ev-site" href={e.url} target="_blank" rel="noreferrer">
                    {siteOf(e.url) || t.original} ↗
                  </a>
                ) : (
                  <span className="ev-site">{e.source.demo ? t.demoTag : ''}</span>
                )}
                {e.placeHint ? (
                  <button
                    className="btn small"
                    disabled={added.includes(e.id)}
                    onClick={() => {
                      setAdded((x) => [...x, e.id]);
                      onAsk(lang === 'en' ? `add ${e.placeHint!.name.en} to my plan` : `把${e.placeHint!.name.zh}加到计划里`);
                    }}
                  >
                    {added.includes(e.id) ? t.added : t.addToPlan}
                  </button>
                ) : (
                  <button className="btn small ghost" onClick={() => onAsk(lang === 'en' ? `Tell me about: ${cleanTitle(e.title)}` : `介绍一下：${cleanTitle(e.title)}，怎么安排进行程？`)}>
                    {t.askAoban}
                  </button>
                )}
              </div>
            </div>
          </article>
        ))}
      </div>

      <div className="sec-head">
        <h2>{t.talking}</h2>
        <p>{t.talkingSub}</p>
      </div>
      {data && !data.hot.length && <div className="card muted">{t.noTalk}</div>}
      <ol className="talk-list" hidden={!data?.hot.length}>
        {data?.hot.map((h, i) => (
          <li key={h.id}>
            <span className="talk-n">{i + 1}</span>
            <button className="talk-q" onClick={() => onAsk(h.title.replace(/（示例.*?）/, ''))}>
              <b>{h.title}</b>
              {h.summary && <span>{h.summary}</span>}
            </button>
            {h.url && (
              <a className="talk-link" href={h.url} target="_blank" rel="noreferrer" aria-label={t.original}>
                ↗
              </a>
            )}
          </li>
        ))}
      </ol>
    </>
  );
}

// ───────────────────────── 实用信息 ─────────────────────────
type Topic = 'shuttle' | 'smoking' | 'typhoon' | 'money' | 'emergency';
const ICON: Record<Topic, string> = { shuttle: '🚌', smoking: '🚭', typhoon: '🌀', money: '💱', emergency: '🆘' };

function Practical({ t, lang, plan, prefs, onAsk, onOpenPlan }: Parameters<typeof DiscoverTab>[0]) {
  const facts = useFacts();
  const L = (x: { zh: string; en: string }) => x[lang];
  const [port, setPort] = useState(prefs?.startPort ?? prefs?.endPort ?? 'border-gate');

  const legs =
    plan?.days.flatMap((d, di) =>
      d.stops
        .map((s, si) => ({ s, prev: d.stops[si - 1] }))
        .filter(({ s }) => s.transport?.mode === 'shuttle' || s.transport?.warn)
        .map(({ s, prev }) => ({ di, s, prev })),
    ) ?? [];

  const title: Record<Topic, string> = {
    shuttle: lang === 'en' ? 'Free hotel shuttles' : '免费发财车',
    smoking: lang === 'en' ? 'No smoking' : '禁烟',
    typhoon: lang === 'en' ? 'Typhoon signals' : '台风信号',
    money: lang === 'en' ? 'Money & payment' : '货币与支付',
    emergency: t.emergency,
  };

  const card = (key: Exclude<Topic, 'emergency'>, fallback: FactFallback & { highlights?: { zh: string[]; en: string[] } }, extra?: React.ReactNode) => {
    const official = facts?.[key as FactTopic]?.official;
    return (
      <section key={key} id={`pi-${key}`} className={`pi-card topic-${key}`}>
        <header className="pi-head">
          <span className="pi-icon" aria-hidden>{ICON[key]}</span>
          <h3>{title[key]}</h3>
          {official ? (
            <span className="badge official">{official.hotel ? t.hotelSite : t.official}</span>
          ) : fallback.checkedAt ? (
            <span className="badge checked">{t.checkedOn(fallback.checkedAt.slice(0, 7))}</span>
          ) : (
            <span className="badge demo">{t.unverified}</span>
          )}
        </header>
        {fallback.highlights && (
          <ul className="pi-facts">
            {fallback.highlights[lang].map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>
        )}
        {extra}
        <details className="pi-more">
          <summary>{t.moreDetail}</summary>
          <FactBody t={t} lang={lang} fact={official} fallback={fallback} />
        </details>
      </section>
    );
  };

  const routes = routesAt(port);
  const month = new Date().getMonth() + 1;
  const typhoonSeason = month >= 5 && month <= 10;
  const topics: Topic[] = ['shuttle', 'smoking', 'typhoon', 'money', 'emergency'];

  return (
    <>
      <nav className="pi-jump" aria-label={t.practical}>
        {topics.map((k) => (
          <button key={k} onClick={() => document.getElementById(`pi-${k}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
            <span aria-hidden>{ICON[k]}</span> {title[k]}
          </button>
        ))}
      </nav>
      <div className="pi-grid">
        {card(
          'shuttle',
          knowledge.shuttle,
          <>
            <div className="pi-sub">
              <h4>{t.shuttleInPlan}</h4>
              {!plan && <p className="muted">{t.shuttleNoPlan}</p>}
              {plan && !legs.length && <p className="muted">{t.shuttleNone}</p>}
              {legs.length > 0 && (
                <ul className="leg-list">
                  {legs.map(({ di, s, prev }) => (
                    <li key={s.id} className={s.transport?.mode === 'shuttle' ? '' : 'warn'}>
                      <button className="linkish" onClick={() => onOpenPlan(di)}>
                        {t.dayN(di + 1)} · {prev ? `${L(prev.name)} → ` : ''}
                        {L(s.name)}
                      </button>
                      <span>{s.transport?.mode === 'shuttle' ? L(s.transport) : L(s.transport!.warn!)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="pi-sub">
              <h4>{t.shuttleFromPort}</h4>
              <div className="port-tabs">
                {PORTS.map((p) => (
                  <button key={p.id} className={port === p.id ? 'on' : ''} onClick={() => setPort(p.id)}>
                    {L(p.name)}
                  </button>
                ))}
              </div>
              {routes.length ? (
                <ul className="route-list">
                  {routes.map((r) => (
                    <li key={r.hotel}>
                      <b>{L(r.name)}</b>
                      <span className="route-every">
                        {r.freq[0] === r.freq[1] ? r.freq[0] : `${r.freq[0]}–${r.freq[1]}`} {t.minEvery}
                      </span>
                      <span className="route-times">
                        <i>{t.shuttleIn}</i> {r.inbound ? `${r.inbound[0]}–${r.inbound[1]}` : '—'}
                      </span>
                      <span className="route-times">
                        <i>{t.shuttleOut}</i> {r.outbound ? `${r.outbound[0]}–${r.outbound[1]}` : '—'}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted">{t.shuttleNoRoute}</p>
              )}
              <p className="fact-src">
                {t.shuttleTableNote}{' '}
                <a href={SHUTTLE_SOURCE.url} target="_blank" rel="noreferrer">
                  {SHUTTLE_SOURCE.title}
                </a>
              </p>
            </div>
          </>,
        )}
        {card('smoking', knowledge.smoking)}
        {card(
          'typhoon',
          knowledge.typhoon,
          <div className="pi-sub">
            <p className="muted" style={{ margin: 0 }}>{typhoonSeason ? t.typhoonNow : t.typhoonOff}</p>
            {plan && (
              <button className="btn small ghost" style={{ marginTop: 8 }} onClick={() => onAsk(lang === 'en' ? 'It is raining, swap outdoor stops for indoor ones' : '下雨了，把户外的地方换成室内')}>
                {t.rainSwapBtn}
              </button>
            )}
          </div>,
        )}
        {card('money', knowledge.money)}
        <section id="pi-emergency" className="pi-card topic-emergency">
          <header className="pi-head">
            <span className="pi-icon" aria-hidden>{ICON.emergency}</span>
            <h3>{t.emergency}</h3>
            <span className="badge checked">{t.checkedOn(knowledge.emergency.checkedAt.slice(0, 7))}</span>
          </header>
          <div className="tel-grid">
            {knowledge.emergency.items.map((e) => (
              <a key={e.number} className={`tel-tile${e.number.length > 6 ? " long" : ""}`} href={`tel:${e.number.replace(/\s/g, '')}`}>
                <b>{e.number}</b>
                <span>{e.label[lang]}</span>
              </a>
            ))}
          </div>
          <p className="pi-note">{knowledge.emergency.note[lang]}</p>
        </section>
      </div>
    </>
  );
}
