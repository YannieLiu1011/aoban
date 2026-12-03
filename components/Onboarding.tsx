'use client';

import { useState } from 'react';
import { dict } from '@/lib/i18n';
import type { Lang, Preferences, ZhihuUser } from '@/lib/types';
import { Mascot, Skyline } from './art';
import PrefsForm from './PrefsForm';
import LangSwitch, { uiLangOf } from './LangSwitch';


export default function Onboarding(props: {
  busy: string;
  script: 'hans' | 'hant';
  onScript: (s: 'hans' | 'hant') => void;
  canLogin: boolean;
  user: ZhihuUser | null;
  onStart: (p: Preferences) => void;
  onFromFavorites: (p: Preferences) => void;
  onSkip: (p: Preferences) => void;
}) {
  const [lang, setLang] = useState<Lang>('zh');
  const [form, setForm] = useState<Preferences>({ tags: [], notes: [], lang: 'zh', safetyMode: null, days: 2 });
  const t = dict(lang);
  const prefs = (): Preferences => ({ ...form, lang });

  return (
    <div className="ob">
      <section className="ob-hero">
        <div className="row">
          <div className="brand">
            <Mascot size={34} inverse />
            <b>{t.appName}</b>
          </div>
          <LangSwitch
            value={uiLangOf(lang, props.script)}
            onChange={(v) => {
              setLang(v === 'en' ? 'en' : 'zh');
              props.onScript(v === 'hant' ? 'hant' : 'hans');
            }}
          />
        </div>
        <h1>{t.obTitle}</h1>
        <p>{t.obSub}</p>
        <Skyline className="ob-skyline" />
      </section>

      <section className="ob-form">
        <h2>{lang === 'en' ? 'What do you like?' : '你喜欢什么样的旅行'}</h2>
        <PrefsForm t={t} lang={lang} p={form} onChange={setForm} />

        <div className="ob-actions">
          <button className="btn" disabled={Boolean(props.busy)} onClick={() => props.onStart(prefs())}>
            {props.busy === 'plan' ? <span className="spin" /> : t.obStart}
          </button>
          <button className="btn ghost" disabled={Boolean(props.busy)} onClick={() => props.onFromFavorites(prefs())}>
            {t.obFromFav}
          </button>
          <p className="muted" style={{ margin: 0, textAlign: 'center' }}>
            {t.obFavHint}
          </p>
          <button className="btn ghost" style={{ border: 0, background: 'none' }} onClick={() => props.onSkip(prefs())}>
            {t.obSkip}
          </button>
        </div>
      </section>
    </div>
  );
}
