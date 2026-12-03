import { json } from '@/lib/http';
import { placeById } from '@/lib/places';
import { getPopularity } from '@/lib/popularity';

export const dynamic = 'force-dynamic';

/** 知乎上最多人推荐的景点和餐厅（热度缓存 24 小时） */
export async function GET() {
  const pop = await getPopularity();
  const view = (e: (typeof pop.sights)[number]) => {
    const p = placeById(e.id)!;
    return { id: e.id, name: p.name, area: p.area, kind: p.kind, count: e.count, score: e.score, samples: e.samples, blurb: p.blurb };
  };
  return json({ sights: pop.sights.map(view), eats: pop.eats.map(view), demo: pop.demo, updatedAt: pop.updatedAt });
}
