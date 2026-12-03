import { json } from '@/lib/http';
import { discoverQuestions, questionAnswers } from '@/lib/zhihu';

export const dynamic = 'force-dynamic';

const TOPIC: Record<string, string> = {
  history: '历史建筑', quiet: '人少 小众', food: '美食', photo: '拍照', female: '女生 安全', solo: '一个人',
  nature: '海边', relaxed: '轻松', family: '亲子', budget: '省钱',
};

/** GET ?tags=history,quiet → 猜你想问；GET ?answers=<问题链接> → 该问题下的回答摘要 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const q = url.searchParams.get('answers');
  if (q) {
    const answers = await questionAnswers(q, 3).catch(() => []);
    return json({ answers });
  }
  const tags = (url.searchParams.get('tags') ?? '').split(',').filter(Boolean);
  const topic = `澳门 旅行 ${tags.map((t) => TOPIC[t] ?? '').join(' ')}`.trim();
  const questions = await discoverQuestions(topic, 4).catch(() => []);
  return json({ questions });
}
