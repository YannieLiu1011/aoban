'use client';

import { useEffect, useRef, useState } from 'react';
import type { Lang } from '@/lib/types';
import { IconGlobe } from './icons';

export type UiLang = 'hans' | 'hant' | 'en';
const OPTIONS: [UiLang, string][] = [
  ['hans', '简体中文'],
  ['hant', '繁體中文'],
  ['en', 'English'],
];
const SHORT: Record<UiLang, string> = { hans: '简', hant: '繁', en: 'EN' };

export const uiLangOf = (lang: Lang, script: 'hans' | 'hant'): UiLang => (lang === 'en' ? 'en' : script);

/** 界面文字：简体 / 繁体 / 英文 */
export default function LangSwitch({ value, onChange }: { value: UiLang; onChange: (v: UiLang) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  return (
    <div className="langsw" ref={ref}>
      <button className="pill" onClick={() => setOpen(!open)} aria-haspopup="menu" aria-expanded={open} aria-label="Language / 语言">
        <IconGlobe /> {SHORT[value]}
      </button>
      {open && (
        <div className="langsw-menu" role="menu" data-no-convert>
          {OPTIONS.map(([k, label]) => (
            <button
              key={k}
              role="menuitemradio"
              aria-checked={value === k}
              className={value === k ? 'on' : ''}
              onClick={() => {
                onChange(k);
                setOpen(false);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
