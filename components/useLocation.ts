'use client';

import { useEffect, useState } from 'react';

export type LocState = { status: 'idle' | 'asking' | 'ok' | 'denied' | 'unsupported'; lat?: number; lng?: number; accuracy?: number };

/** 用户点了「显示离我多远」之后才开始定位（不会一打开就弹权限） */
export function useLocation(enabled: boolean): LocState {
  const [state, setState] = useState<LocState>({ status: 'idle' });
  useEffect(() => {
    if (!enabled) return;
    if (!('geolocation' in navigator) || !window.isSecureContext) {
      setState({ status: 'unsupported' });
      return;
    }
    setState((s) => (s.status === 'ok' ? s : { status: 'asking' }));
    const id = navigator.geolocation.watchPosition(
      (p) => setState({ status: 'ok', lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
      () => setState({ status: 'denied' }),
      { enableHighAccuracy: true, maximumAge: 15_000, timeout: 20_000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [enabled]);
  return state;
}
