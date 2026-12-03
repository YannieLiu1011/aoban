import { planWithZhihu } from '@/lib/routeSeeds';
import { enrichPlan } from '@/lib/enrich';
import { getPopularity } from '@/lib/popularity';
import { cleanPrefs, fail, json, TAG_ZH } from '@/lib/http';
import { detectIntent, extractPreferences } from '@/lib/intent';
import { placeById } from '@/lib/places';
import { addPlace, generatePlan, moveStop, rainSwap, relaxDay, removePlace } from '@/lib/planner';
import { safetyOn } from '@/lib/reminders';
import type { ChatMessage, Plan, Preferences, Source } from '@/lib/types';
import { SHUTTLE_SOURCE } from '@/lib/shuttle';
import { isLow, kbSearch, localKnowledge, ZHIHU_CONFIGURED, zhida, zhihuSearch } from '@/lib/zhihu';

export const dynamic = 'force-dynamic';

interface Body {
  text: string;
  prefs?: Partial<Preferences>;
  plan?: Plan | null;
  history?: { role: 'user' | 'assistant'; text: string }[];
}

const now = () => new Date().toISOString();
const mid = () => Math.random().toString(36).slice(2, 10);

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as Body | null;
  const text = body?.text?.trim();
  if (!text) return fail('请输入内容');
  if (text.length > 500) return fail('一次最多 500 字');

  // 从这句话里提取偏好，立即参与本次回答
  const found = extractPreferences(text);
  const base = cleanPrefs(body?.prefs);
  const prefs: Preferences = {
    ...base,
    tags: Array.from(new Set([...base.tags, ...found.tags])),
    notes: Array.from(new Set([...base.notes, ...found.notes])),
    startPort: found.startPort ?? base.startPort,
    endPort: found.endPort ?? base.endPort,
  };
  const learned = [...found.tags.filter((t) => !base.tags.includes(t)).map((t) => TAG_ZH[t]), ...found.notes.filter((n) => !base.notes.includes(n))];
  const portChanged = prefs.startPort !== base.startPort || prefs.endPort !== base.endPort;
  const prefsPatch = learned.length || portChanged ? { tags: prefs.tags, notes: prefs.notes, startPort: prefs.startPort, endPort: prefs.endPort } : undefined;
  const en = prefs.lang === 'en';
  const memo = learned.length ? (en ? `Noted your preference: ${learned.join(', ')}.\n\n` : `已记住你的偏好：${learned.join('、')}。\n\n`) : '';

  const plan = body?.plan ?? null;
  const intent = await detectIntent(text, plan);

  try {
    if (intent.kind === 'generate') {
      const p = { ...prefs, days: intent.days ?? prefs.days };
      const pop = await getPopularity().catch(() => null);
      const newPlan = await planWithZhihu(p, { popularity: pop?.byId });
      const reply: ChatMessage = {
        id: mid(),
        role: 'assistant',
        text: memo + (en ? `Your ${p.days}-day plan is ready in the Planner tab.` : `${p.days} 天的行程已经写进计划本了，去「计划本」看看吧。`),
        planChanged: true,
      };
      return json({ reply, plan: newPlan, prefsPatch: { ...(prefsPatch ?? {}), days: p.days } });
    }

    if (plan && intent.kind !== 'ask') {
      const place = 'placeId' in intent ? placeById(intent.placeId) : undefined;
      let result;
      if (intent.kind === 'move' && place) result = moveStop(plan, prefs, place, intent.day, intent.slot);
      else if (intent.kind === 'remove' && place) result = removePlace(plan, prefs, place);
      else if (intent.kind === 'add' && place) result = addPlace(plan, prefs, place, intent.day);
      else if (intent.kind === 'relax') result = relaxDay(plan, prefs, intent.day, intent.part);
      else if (intent.kind === 'rain') result = rainSwap(plan, prefs, intent.day);
      if (result) {
        const newPlan = result.changed ? await enrichPlan(result.plan) : plan;
        const reply: ChatMessage = { id: mid(), role: 'assistant', text: memo + (en ? result.summary.en : result.summary.zh), planChanged: result.changed };
        return json({ reply, plan: result.changed ? newPlan : undefined, prefsPatch });
      }
    }

    const answer = await ask(text, prefs, body?.history ?? [], plan);
    return json({ reply: { ...answer, text: memo + answer.text }, prefsPatch });
  } catch (e) {
    console.error('[chat]', e);
    return json({ reply: { id: mid(), role: 'assistant', text: en ? 'Something went wrong. Please try again.' : '出了点问题，请稍后再试。' } });
  }
}

async function ask(question: string, prefs: Preferences, history: { role: 'user' | 'assistant'; text: string }[], plan: Plan | null = null): Promise<ChatMessage> {
  const en = prefs.lang === 'en';
  // 把计划本的大致安排告诉直答，让回答贴着用户的行程
  const planBrief = plan?.days
    .slice(0, 3)
    .map((d, i) => `第${i + 1}天：${d.stops.map((s) => `${s.start}${s.name.zh}`).join('→')}`)
    .join('；');
  const safe = safetyOn(prefs);
  const context = [
    prefs.tags.length ? `偏好：${prefs.tags.map((t) => TAG_ZH[t]).join('、')}` : '',
    prefs.notes.length ? `其他：${prefs.notes.join('、')}` : '',
    safe ? '用户独自或女生出行，涉及夜间时请提醒安全' : '',
    planBrief ? `用户的计划本：${planBrief}` : '',
  ]
    .filter(Boolean)
    .join('；');
  const prompt = `${question}\n\n（背景：用户正在澳门旅行${context ? `，${context}` : ''}。${en ? 'Please answer in English.' : ''}）`;

  const kbP = kbSearch(question).catch(() => localKnowledge(question));
  const searchP = zhihuSearch(`澳门 ${question}`, 3).catch(() => []);
  const zhidaP = (ZHIHU_CONFIGURED && (await isLow('zhida_openai')) ? Promise.reject(new Error('quota')) : zhida(prompt, history.slice(-6).map((h) => ({ role: h.role, content: h.text })))).catch(
    () => null,
  );
  const [kb, hits, z] = await Promise.all([kbP, searchP, zhidaP]);

  const sources: Source[] = [];
  if (z) sources.push({ kind: 'experience', title: '知乎直答', fetchedAt: now(), demo: z.demo });
  for (const h of hits) sources.push({ kind: 'experience', title: h.author ? `${h.title} — ${h.author}` : h.title, url: h.url, fetchedAt: now(), demo: h.demo });
  for (const k of kb) sources.push({ kind: k.url ? 'official' : 'knowledge', title: `澳伴知识库 · ${k.title}`, url: k.url, fetchedAt: now(), demo: k.demo });

  let text = z?.answer?.trim() ?? '';
  if (!text) {
    // 直答不可用或额度不足：用知识库和搜索结果兜底
    text = kb.length
      ? kb.map((k) => `${k.title}：${k.text}`).join('\n\n')
      : hits.length
        ? `${en ? 'Here is what travellers on Zhihu say:' : '知乎上的游客经验：'}\n${hits.map((h) => `· ${h.excerpt}`).join('\n')}`
        : en
          ? "I couldn't find an answer right now."
          : '暂时没找到答案，换个问法试试？';
  } else if (kb.length && !z?.demo) {
    text += `\n\n${en ? 'From the Aoban knowledge base' : '澳伴知识库补充'}：${kb[0].text}`;
  }
  // 问到发财车：直接列出计划本里哪几程能坐、哪几程赶不上末班
  if (plan && /发财车|发财巴|接驳|穿梭巴士|shuttle/i.test(question)) {
    const lines = plan.days.flatMap((d, di) =>
      d.stops
        .map((s, si) => ({ s, prev: d.stops[si - 1] }))
        .filter(({ s }) => s.transport?.mode === 'shuttle' || s.transport?.warn)
        .map(({ s, prev }) => {
          const tr = s.transport!;
          const what = tr.mode === 'shuttle' ? tr[en ? 'en' : 'zh'] : tr.warn![en ? 'en' : 'zh'];
          return `- ${en ? `Day ${di + 1}` : `第 ${di + 1} 天`} ${prev ? prev.name[en ? 'en' : 'zh'] : ''} → ${s.name[en ? 'en' : 'zh']}：${what}`;
        }),
    );
    text += lines.length
      ? `\n\n**${en ? 'In your plan' : '你的计划本里'}**\n${lines.join('\n')}`
      : `\n\n${en ? 'No leg of your current plan has a direct shuttle.' : '你现在的计划本里没有顺路的发财车。'}`;
    sources.push({ kind: 'knowledge', title: SHUTTLE_SOURCE.title, url: SHUTTLE_SOURCE.url, fetchedAt: SHUTTLE_SOURCE.checkedAt });
  }
  return { id: mid(), role: 'assistant', text, sources };
}
