import { planWithZhihu } from '@/lib/routeSeeds';
import { enrichPlan } from '@/lib/enrich';
import { getPopularity } from '@/lib/popularity';
import { cleanPrefs, fail, json, TAG_ZH } from '@/lib/http';
import { detectIntent, extractPreferences } from '@/lib/intent';
import { findPlaces, km, placeById, PLACES, PORTS } from '@/lib/places';
import { faqSources, matchFaq } from '@/lib/faq';
import { addPlace, generatePlan, howToGo, moveStop, rainSwap, relaxDay, removePlace, type Endpoint } from '@/lib/planner';
import { safetyOn } from '@/lib/reminders';
import type { ChatMessage, Plan, Preferences, Source } from '@/lib/types';
import { SHUTTLE_SOURCE } from '@/lib/shuttle';
import { llmQuick } from '@/lib/llm';
import { cardFaithful, summarize } from '@/lib/summary';
import type { AnswerCard } from '@/lib/types';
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

  // 不是改计划的话：先看是不是「A 到 B 怎么去」或常见问题 —— 澳伴自己能准确回答，不用知乎额度
  if (!en && !/(加|删|去掉|换成|挪|改到|改成|安排|生成|排一?个?行程)/.test(text)) {
    const local = localAnswer(text);
    if (local) return json({ reply: { ...local, text: memo + local.text }, prefsPatch });
  }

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

/** 文字里提到的地点和口岸（按出现顺序） */
function endpoints(text: string): Endpoint[] {
  const hits: { e: Endpoint; at: number }[] = [];
  for (const p of findPlaces(text)) hits.push({ e: p, at: text.indexOf(p.name.zh) >= 0 ? text.indexOf(p.name.zh) : text.length });
  for (const p of PORTS) {
    const at = Math.min(...p.aliases.map((a) => (text.indexOf(a) >= 0 ? text.indexOf(a) : Infinity)));
    if (at < Infinity) hits.push({ e: p, at });
  }
  // findPlaces 已按出现顺序；口岸插进去后重新排一次（位置找不到的保持原顺序）
  return hits.sort((a, b) => a.at - b.at).map((h) => h.e);
}

function localAnswer(text: string): ChatMessage | null {
  if (/怎么去|怎么走|怎么过去|怎样去|如何去|多远|多久能到|坐什么车/.test(text)) {
    const eps = endpoints(text);
    if (eps.length >= 2) {
      const r = howToGo(eps[0], eps[1]);
      return {
        id: mid(),
        role: 'assistant',
        text: r.text,
        card: r.card,
        sources: [
          { kind: 'knowledge', title: '澳伴路线计算（按距离、发财车时刻、巴士和的士收费估算）', fetchedAt: now() },
          { kind: 'official', title: '澳门交通事务局（巴士、的士收费）', url: 'https://www.dsat.gov.mo', fetchedAt: now() },
        ],
      };
    }
  }
  // 「X 附近吃什么」：从地点库里找 1 公里内的餐厅小吃
  if (/(附近|周边|旁边|一带).*(吃|美食|餐厅|小吃|好吃)|吃什么|哪里好吃/.test(text)) {
    const at = endpoints(text)[0];
    if (at) {
      const near = PLACES.filter((p) => p.kind === 'food' && km(p, at) < 1.2)
        .map((p) => ({ p, d: km(p, at) }))
        .sort((x, y) => x.d - y.d)
        .slice(0, 4);
      if (near.length) {
        const dist = (d: number) => (d < 1 ? `${Math.max(50, Math.round((d * 1000) / 50) * 50)} 米` : `${d.toFixed(1)} 公里`);
        return {
          id: mid(),
          role: 'assistant',
          text: `${at.name.zh}附近可以吃：\n${near.map(({ p, d }) => `- **${p.name.zh}**（约 ${dist(d)}）：${p.blurb.zh}`).join('\n')}`,
          card: {
            headline: `${at.name.zh}附近 ${near.length} 家值得吃的`,
            points: near.map(({ p, d }) => ({ icon: '🍜', title: p.name.zh.slice(0, 8), text: `约 ${dist(d)} · ${p.blurb.zh}`.slice(0, 44) })),
          },
          sources: [{ kind: 'knowledge', title: '澳伴地点库（团队整理）', fetchedAt: now() }],
        };
      }
    }
  }
  const f = matchFaq(text);
  if (f) return { id: mid(), role: 'assistant', text: f.text, card: f.card, sources: faqSources(f, now()) };
  return null;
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
  const prompt = `${question}\n\n（背景：用户正在澳门旅行${context ? `，${context}` : ''}。${en ? 'Please answer in English, under 150 words: one-line conclusion first, then 3–4 short bullet points.' : '请简洁回答，250 字以内：第一句直接给结论，再列 3–4 个要点，每点一句话，金额、时间写具体。'}）`;

  const kbP = kbSearch(question).catch(() => localKnowledge(question));
  const searchP = zhihuSearch(`澳门 ${question}`, 3).catch(() => []);
  const low = ZHIHU_CONFIGURED && (await isLow('zhida_openai'));
  let zhidaFail = '';
  const zhidaP = (low ? Promise.reject(new Error('quota')) : zhida(prompt, history.slice(-6).map((h) => ({ role: h.role, content: h.text })))).catch((e: Error) => {
    zhidaFail = low || /quota|额度|limit|429/i.test(String(e?.message)) ? 'quota' : 'down';
    console.error('[zhida]', e?.message);
    return null;
  });
  const [kb, hits, z] = await Promise.all([kbP, searchP, zhidaP]);

  const sources: Source[] = [];
  if (z) sources.push({ kind: 'experience', title: '知乎直答', fetchedAt: now(), demo: z.demo });
  for (const h of hits) sources.push({ kind: 'experience', title: h.author ? `${h.title} — ${h.author}` : h.title, url: h.url, fetchedAt: now(), demo: h.demo });
  for (const k of kb) sources.push({ kind: k.url ? 'official' : 'knowledge', title: `澳伴知识库 · ${k.title}`, url: k.url, fetchedAt: now(), demo: k.demo });

  let text = z?.answer?.trim() ?? '';
  if (!text) {
    // 直答不可用或额度不足：用知识库和搜索结果兜底，并如实告诉用户
    const why = zhidaFail === 'quota' ? (en ? "Zhihu's answer quota for today is used up" : '知乎直答今天的额度已用完') : en ? 'Zhihu answers are unreachable right now' : '知乎直答暂时连不上';
    const placeHit = findPlaces(question)[0];
    const fallback = kb.length
      ? kb.map((k) => `${k.title}：${k.text}`).join('\n\n')
      : placeHit
        ? `${placeHit.name[en ? 'en' : 'zh']}：${placeHit.blurb[en ? 'en' : 'zh']}${placeHit.quietTip ? ` ${placeHit.quietTip[en ? 'en' : 'zh']}` : ''}`
        : '';
    text = fallback || hits.length > 0
      ? `${zhidaFail ? `（${why}，${en ? 'here is what Aoban has' : '先给你澳伴整理的信息'}）\n\n` : ''}${fallback || `${en ? 'Here is what travellers on Zhihu say:' : '知乎上的游客经验：'}\n${hits.map((h) => `· ${h.excerpt}`).join('\n')}`}`
      : en
        ? `${why}. Try one of the common questions below — Aoban can answer those offline.`
        : `${zhidaFail ? `${why}。` : '暂时没找到答案。'}可以点下面的「常见问题」，这些澳伴不联网也能准确回答；问路线可以说「从 A 到 B 怎么去」。`;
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
  const card = await toCard(text, question, en);
  return { id: mid(), role: 'assistant', text, sources, card: card ?? undefined };
}

/** 长回答 → 要点卡：先试模型（数字必须出自原文），不行用规则版本 */
async function toCard(text: string, question: string, en: boolean): Promise<AnswerCard | null> {
  if (text.length < 90) return null;
  const sys = en
    ? 'Condense the travel answer into a card. JSON: {"headline": one-sentence conclusion (<=20 words), "points": [{"icon": one emoji, "title": 1-3 words, "text": <=18 words}] (max 4), "warn": the single most important caution or empty}. Use ONLY facts from the answer, keep numbers exactly.'
    : '把旅行回答压缩成要点卡。JSON 格式：{"headline":"一句话结论，30 字以内","points":[{"icon":"一个 emoji","title":"2-6 个字的小标题","text":"30 字以内"}]（最多 4 条）,"warn":"最需要注意的一条，没有就留空"}。只能用回答里出现的信息，金额、时间、数字一字不改，不要补充新内容。';
  const raw = await llmQuick(sys, `问题：${question}\n\n回答：${text}`);
  if (raw) {
    try {
      const c = JSON.parse(raw.replace(/^```(json)?|```$/g, '').trim()) as AnswerCard;
      if (c?.headline && Array.isArray(c.points)) {
        const card: AnswerCard = {
          headline: String(c.headline).slice(0, 60),
          points: c.points.slice(0, 4).filter((p) => p?.text).map((p) => ({ icon: String(p.icon || '📍').slice(0, 4), title: String(p.title || '').slice(0, 10), text: String(p.text).slice(0, 60) })),
          warn: c.warn ? String(c.warn).slice(0, 60) : undefined,
        };
        if (cardFaithful(card, text)) return card;
      }
    } catch {
      /* 走规则版本 */
    }
  }
  return summarize(text);
}
