/**
 * 导航：直接拉起地图 App 的步行导航（应用内做不了逐向导航，交给专业地图）。
 * 坐标是 WGS-84（data/places.json）。没有坐标时退回按名称搜索。
 */
export type MapApp = 'amap' | 'apple' | 'google';

export interface NavTarget {
  name: string;
  lat?: number;
  lng?: number;
}

export function navUrl(app: MapApp, t: NavTarget): string {
  const name = encodeURIComponent(t.name);
  const has = t.lat !== undefined && t.lng !== undefined;
  if (app === 'amap') {
    return has
      ? `https://uri.amap.com/navigation?to=${t.lng},${t.lat},${name}&mode=walk&coordinate=wgs84&callnative=1`
      : `https://uri.amap.com/search?keyword=${encodeURIComponent(`澳门 ${t.name}`)}&callnative=1`;
  }
  if (app === 'apple') {
    return has ? `https://maps.apple.com/?daddr=${t.lat},${t.lng}&dirflg=w&q=${name}` : `https://maps.apple.com/?q=${encodeURIComponent(`澳门 ${t.name}`)}`;
  }
  return has
    ? `https://www.google.com/maps/dir/?api=1&destination=${t.lat},${t.lng}&travelmode=walking`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`Macau ${t.name}`)}`;
}

/** 直线距离（米） */
export function meters(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}
