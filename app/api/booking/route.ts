import { cleanPrefs, fail, json } from '@/lib/http';
import { llmJson } from '@/lib/llm';
import { addFixedStop } from '@/lib/planner';
import { extractByRules, type BookingItem } from '@/lib/booking';
import type { Plan, Preferences } from '@/lib/types';
import { parsePdf, ZhihuError } from '@/lib/zhihu';

export const dynamic = 'force-dynamic';

/** 订单导入：上传酒店、船票、门票确认单 PDF，识别后写进计划本 */
export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const file = form?.get('file');
  if (!(file instanceof File)) return fail('请选择一个 PDF 文件');
  if (file.size > 10 * 1024 * 1024) return fail('文件不能超过 10MB');
  let plan: Plan | null = null;
  let prefs: Preferences;
  try {
    plan = JSON.parse(String(form!.get('plan') ?? 'null')) as Plan | null;
    prefs = cleanPrefs(JSON.parse(String(form!.get('prefs') ?? '{}')));
  } catch {
    return fail('参数格式不对');
  }
  if (!plan?.days?.length) return fail('请先生成行程，再导入订单');

  let parsed: { text: string; demo?: boolean };
  try {
    parsed = await parsePdf(await file.arrayBuffer(), file.name || 'booking.pdf');
  } catch (e) {
    const msg = e instanceof ZhihuError && e.limited ? '今天的 PDF 解析次数用完了（每天 10 次），明天再试' : 'PDF 解析失败，请换一个文件试试';
    return fail(msg, 502);
  }
  let items = extractByRules(parsed.text);
  if (!items.length) {
    const out = await llmJson<{ items: BookingItem[] }>(
      '从订单文本中提取行程固定项（酒店入住/退房、船票/航班出发或抵达、门票场次）。dayIndex 是相对行程第一天的序号（从 0 开始），time 为 HH:mm。',
      parsed.text.slice(0, 4000),
    );
    items = (out?.items ?? []).filter((i) => i.title && /^\d{2}:\d{2}$/.test(i.time));
  }
  if (!items.length) return json({ error: '没有在文件里识别到日期和时间', text: parsed.text.slice(0, 300) }, 422);

  for (const it of items) plan = addFixedStop(plan!, prefs, it).plan;
  return json({ plan, items, demo: Boolean(parsed.demo) });
}
