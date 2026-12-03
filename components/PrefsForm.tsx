'use client';

import type { Dict } from '@/lib/i18n';
import { PORTS, TAG_PARENT, withParents } from '@/lib/places';
import type { Budget, Island, Lang, Preferences, PrefTag } from '@/lib/types';
import IdolPanel from './IdolPanel';

/** 一级标签 */
export const LEVEL1: PrefTag[] = ['idol', 'trip', 'food', 'photo'];
/** 二级、三级标签 */
export const CHILDREN: Partial<Record<PrefTag, PrefTag[]>> = {
  idol: ['kpop', 'cpop'],
  trip: ['solo', 'couple', 'family', 'friends'],
  family: ['elder', 'kids'],
};
/** 偏好表单里能直接点到的所有标签（其余标签只会从对话里学到） */
export const FORM_TAGS = new Set<PrefTag>(['idol', 'kpop', 'cpop', 'trip', 'solo', 'couple', 'family', 'friends', 'elder', 'kids', 'food', 'photo']);
/** 兼容旧代码：所有可选标签 */
export const ALL_TAGS: PrefTag[] = [...FORM_TAGS];

const BUDGETS: Budget[] = ['low', 'mid', 'high'];
const ISLANDS: Island[] = ['taipa', 'peninsula', 'coloane'];

const descendants = (t: PrefTag): PrefTag[] => (CHILDREN[t] ?? []).flatMap((c) => [c, ...descendants(c)]);

/** 点标签：选子标签自动带上父标签；取消父标签连同子标签一起取消 */
export function toggleTag(p: Preferences, tag: PrefTag): Preferences {
  const on = p.tags.includes(tag);
  if (on) {
    const drop = new Set([tag, ...descendants(tag)]);
    return { ...p, tags: p.tags.filter((x) => !drop.has(x)), idolRoutes: drop.has('idol') ? [] : p.idolRoutes };
  }
  return { ...p, tags: withParents([...p.tags, tag]) };
}

/** 按层级排好顺序的标签（计划本顶部显示用） */
export function orderedTags(tags: PrefTag[]): PrefTag[] {
  const out: PrefTag[] = [];
  const walk = (t: PrefTag) => {
    if (!tags.includes(t)) return;
    out.push(t);
    (CHILDREN[t] ?? []).forEach(walk);
  };
  LEVEL1.forEach(walk);
  return [...out, ...tags.filter((t) => !out.includes(t) && !TAG_PARENT[t])];
}

export default function PrefsForm(props: { t: Dict; lang: Lang; p: Preferences; onChange: (p: Preferences) => void; showPorts?: boolean }) {
  const { t, lang, p, onChange } = props;
  const set = (patch: Partial<Preferences>) => onChange({ ...p, ...patch });

  const chip = (tag: PrefTag, small = false) => (
    <button key={tag} className={`chip ${small ? 'sub' : ''} ${p.tags.includes(tag) ? 'on' : ''}`} aria-pressed={p.tags.includes(tag)} onClick={() => onChange(toggleTag(p, tag))}>
      {t.tags[tag]}
    </button>
  );
  const subRow = (parent: PrefTag, depth: number) =>
    p.tags.includes(parent) && CHILDREN[parent] ? (
      <div className={`chips subchips depth-${depth}`} role="group" aria-label={t.tags[parent]}>
        <span className="sub-label">{t.tags[parent]}</span>
        {CHILDREN[parent]!.map((c) => chip(c, true))}
      </div>
    ) : null;

  const extra = p.tags.filter((x) => !FORM_TAGS.has(x));
  const portSelect = (key: 'startPort' | 'endPort', label: string) => (
    <label className="port-select">
      <span>{label}</span>
      <select value={p[key] ?? ''} onChange={(e) => set({ [key]: e.target.value || undefined })}>
        <option value="">{t.portNone}</option>
        {PORTS.map((port) => (
          <option key={port.id} value={port.id}>
            {port.name[lang]}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <div className="prefs-form">
      <div className="chips">{LEVEL1.map((tag) => chip(tag))}</div>
      {subRow('idol', 1)}
      {subRow('trip', 1)}
      {subRow('family', 2)}
      {/* 点了「追星」之后出现：明星同款路线（含规划好的地图）、同款店铺和景点 */}
      {p.tags.includes('idol') && (
        <IdolPanel
          t={t}
          groups={(['kpop', 'cpop'] as const).filter((g) => p.tags.includes(g))}
          islands={p.islands ?? []}
          days={p.days}
          picked={p.idolRoutes ?? []}
          onPick={(ids) => set({ idolRoutes: ids })}
        />
      )}
      {(p.tags.includes('solo') || p.tags.includes('female')) && (
        <p className="muted" style={{ margin: '8px 0 0' }}>
          {t.safetyDesc}
        </p>
      )}

      {extra.length > 0 && (
        <div className="extra-tags">
          <span className="muted">{t.otherTags}</span>
          <div className="chips">
            {extra.map((tag) => (
              <button key={tag} className="chip sub on" onClick={() => set({ tags: p.tags.filter((x) => x !== tag) })}>
                {t.tags[tag]} ×
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="row" style={{ marginTop: 18, gap: 14 }}>
        <b>{t.obDays}</b>
        <div className="stepper">
          <button onClick={() => set({ days: Math.max(1, p.days - 1) })} aria-label="−">
            −
          </button>
          <span aria-live="polite">{p.days}</span>
          <button onClick={() => set({ days: Math.min(5, p.days + 1) })} aria-label="+">
            +
          </button>
        </div>
      </div>

      {props.showPorts !== false && (
        <div className="ports">
          {portSelect('startPort', t.startPort)}
          {portSelect('endPort', t.endPort)}
        </div>
      )}

      <div className="pref-block">
        <b>{t.budgetTitle}</b>
        <div className="seg" role="radiogroup" aria-label={t.budgetTitle}>
          {BUDGETS.map((b) => (
            <button key={b} role="radio" aria-checked={p.budget === b} className={p.budget === b ? 'on' : ''} onClick={() => set({ budget: p.budget === b ? undefined : b })}>
              {t.budgetOpts[b]}
            </button>
          ))}
        </div>
        <p className="muted">{t.budgetHint}</p>
      </div>

      <div className="pref-block">
        <b>{t.islandsTitle}</b>
        <div className="chips">
          {ISLANDS.map((i) => {
            const on = p.islands?.includes(i) ?? false;
            return (
              <button
                key={i}
                className={`chip ${on ? 'on' : ''}`}
                aria-pressed={on}
                onClick={() => set({ islands: on ? (p.islands ?? []).filter((x) => x !== i) : [...(p.islands ?? []), i] })}
              >
                {t.islandNames[i]}
              </button>
            );
          })}
        </div>
        <p className="muted">{t.islandsHint}</p>
      </div>
    </div>
  );
}
