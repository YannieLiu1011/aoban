import { idolRouteById } from './idol';
import { portById } from './places';
import type { Preferences } from './types';

export const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });

export const fail = (message: string, status = 400) => json({ error: message }, status);

export const DEFAULT_PREFS: Preferences = { tags: [], notes: [], lang: 'zh', safetyMode: null, days: 2 };

/** 前端传来的偏好做一次清洗，防止异常值 */
export function cleanPrefs(p: Partial<Preferences> | undefined): Preferences {
  const allowed = ['first', 'history', 'quiet', 'food', 'photo', 'budget', 'relaxed', 'solo', 'female', 'family', 'nature', 'idol', 'kpop', 'cpop', 'trip', 'couple', 'friends', 'elder', 'kids'];
  return {
    tags: Array.isArray(p?.tags) ? (p!.tags.filter((t) => allowed.includes(t)) as Preferences['tags']) : [],
    notes: Array.isArray(p?.notes) ? p!.notes.filter((n) => typeof n === 'string').slice(0, 20) : [],
    lang: p?.lang === 'en' ? 'en' : 'zh',
    safetyMode: typeof p?.safetyMode === 'boolean' ? p.safetyMode : null,
    days: Math.min(Math.max(Number(p?.days) || 2, 1), 5),
    startPort: portById(p?.startPort)?.id,
    endPort: portById(p?.endPort)?.id,
    budget: p?.budget === 'low' || p?.budget === 'mid' || p?.budget === 'high' ? p.budget : undefined,
    islands: Array.isArray(p?.islands) ? p!.islands.filter((i) => i === 'peninsula' || i === 'taipa' || i === 'coloane') : undefined,
    idolRoutes: Array.isArray(p?.idolRoutes) ? p!.idolRoutes.filter((id) => typeof id === 'string' && idolRouteById(id)).slice(0, 5) : undefined,
  };
}

export const TAG_ZH: Record<string, string> = {
  first: '第一次来澳门', history: '历史感', quiet: '人少', food: '美食', photo: '拍照', budget: '省钱', relaxed: '轻松节奏',
  solo: '独自出行', female: '女生出行', family: '家庭出游', nature: '自然海边',
  idol: '追星', kpop: '韩娱', cpop: '内娱', trip: '出游', couple: '情侣出游', friends: '和朋友出游', elder: '带老人', kids: '带小孩',
};
