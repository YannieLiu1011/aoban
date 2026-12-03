// 简单的线性图标
const base = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

export const IconChat = () => (
  <svg viewBox="0 0 24 24" {...base}>
    <path d="M4 5h16v11H9l-5 4z" />
    <path d="M8 10h8M8 13h5" />
  </svg>
);
export const IconPlan = () => (
  <svg viewBox="0 0 24 24" {...base}>
    <rect x="4" y="4" width="16" height="17" rx="2" />
    <path d="M8 2v4M16 2v4M8 11h8M8 15h5" />
  </svg>
);
export const IconDiscover = () => (
  <svg viewBox="0 0 24 24" {...base}>
    <circle cx="12" cy="12" r="9" />
    <path d="M15.5 8.5l-2 5-5 2 2-5z" />
  </svg>
);
export const IconShield = () => (
  <svg viewBox="0 0 24 24" width="15" height="15" {...base}>
    <path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" />
  </svg>
);
export const IconToday = () => (
  <svg viewBox="0 0 24 24" {...base}>
    <path d="M12 21s-6.5-5.6-6.5-11A6.5 6.5 0 0 1 18.5 10c0 5.4-6.5 11-6.5 11z" />
    <circle cx="12" cy="10" r="2.5" />
  </svg>
);
export const IconTranslate = () => (
  <svg viewBox="0 0 24 24" {...base}>
    <path d="M4 5h9M8.5 3v2M6 5c0 4 3 7 6 8M11 5c0 4-3 8-7 9" />
    <path d="M13 21l4-10 4 10M14.5 17.5h5" />
  </svg>
);
export const IconMic = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" {...base}>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
  </svg>
);
export const IconSpeaker = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" {...base}>
    <path d="M4 9h4l5-4v14l-5-4H4z" />
    <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />
  </svg>
);
export const IconSwap = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" {...base}>
    <path d="M4 8h14l-3-3M20 16H6l3 3" />
  </svg>
);
export const IconGlobe = () => (
  <svg viewBox="0 0 24 24" width="15" height="15" {...base}>
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z" />
  </svg>
);
