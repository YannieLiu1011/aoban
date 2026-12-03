/**
 * 把一组攻略（收藏、知乎搜索结果、用户粘贴的正文）变成「优先安排的地点」+「推断出的偏好」。
 */
import { findPlaces, inferTags } from './places';
import type { PrefTag, Source, SourceKind } from './types';

export interface GuideText {
  title: string;
  text: string;
  url?: string;
  demo?: boolean;
}

export interface Seeds {
  seedIds: string[];
  seedSources: Record<string, Source[]>;
  tags: PrefTag[];
  placeNames: { zh: string; en: string }[];
}

export function seedsFrom(guides: GuideText[], kind: SourceKind, label: string): Seeds {
  const seedIds: string[] = [];
  const seedSources: Record<string, Source[]> = {};
  const placeNames: Seeds['placeNames'] = [];
  for (const g of guides) {
    for (const p of findPlaces(`${g.title} ${g.text}`)) {
      if (!seedIds.includes(p.id)) {
        seedIds.push(p.id);
        placeNames.push(p.name);
      }
      const list = (seedSources[p.id] ??= []);
      if (!list.some((s) => s.title.endsWith(g.title)))
        list.push({ kind, title: `${label}：${g.title}`, url: g.url, fetchedAt: new Date().toISOString(), demo: g.demo });
    }
  }
  const tags = inferTags(guides.map((g) => `${g.title} ${g.text}`).join(' '));
  return { seedIds, seedSources, tags, placeNames };
}
