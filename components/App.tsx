'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { dict } from '@/lib/i18n';
import type { NavTarget } from '@/lib/nav';
import { generatePlan, recompute } from '@/lib/planner';
import type { ChatMessage, Plan, Preferences, PrefTag, Source, SuggestedQuestion, ZhihuUser } from '@/lib/types';
import ChatTab from './ChatTab';
import DiscoverTab, { type DiscoverSeg } from './DiscoverTab';
import { Mascot, Skyline } from './art';
import { IconChat, IconDiscover, IconPlan, IconShield, IconToday, IconTranslate } from './icons';
import LangSwitch, { uiLangOf, type UiLang } from './LangSwitch';
import TranslateTab from './TranslateTab';
import AnswerSheet from './AnswerSheet';
import { useHant } from './useHant';
import { toHans } from '@/lib/hant';
import GuidesSheet, { type GuideRequest } from './GuidesSheet';
import Onboarding from './Onboarding';
import HistorySheet, { type ChatSession } from './HistorySheet';
import NavSheet from './NavSheet';
import PrefsSheet from './PrefsSheet';
import QrCode from './QrCode';
import TodayTab from './TodayTab';
import PlanTab from './PlanTab';
import SafetySheet from './SafetySheet';

type Tab = 'today' | 'plan' | 'chat' | 'translate' | 'discover';
interface Status {
  zhihu: boolean;
  oauth: boolean;
  llm: boolean;
  demoOwner?: boolean;
  interpret?: boolean;
  user: ZhihuUser | null;
}

const store = {
  get<T>(k: string): T | null {
    try {
      const v = localStorage.getItem(`aoban.${k}`);
      return v ? (JSON.parse(v) as T) : null;
    } catch {
      return null;
    }
  },
  set(k: string, v: unknown) {
    try {
      localStorage.setItem(`aoban.${k}`, JSON.stringify(v));
    } catch {
      /* 隐私模式等情况下忽略 */
    }
  },
};

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}
/** 路演断网演示：页面地址加 ?offline=1，直接用团队整理的推荐路线 */
const forceOffline = () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('offline') === '1';
const post = (body: unknown): RequestInit => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const mid = () => Math.random().toString(36).slice(2, 10);

export default function App() {
  const [ready, setReady] = useState(false);
  const [prefs, setPrefs] = useState<Preferences | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [tab, setTab] = useState<Tab>('plan');
  const [discoverSeg, setDiscoverSeg] = useState<DiscoverSeg>('spots');
  const [dayIdx, setDayIdx] = useState(0);
  const [origin, setOrigin] = useState('');
  const [lanUrl, setLanUrl] = useState('');
  const [status, setStatus] = useState<Status | null>(null);
  const [suggestions, setSuggestions] = useState<SuggestedQuestion[]>([]);
  const [busy, setBusy] = useState<'' | 'plan' | 'chat' | 'fav' | 'pdf'>('');
  const [toast, setToast] = useState('');
  const [sheet, setSheet] = useState(false);
  const [guidesOpen, setGuidesOpen] = useState(false);
  const [navTarget, setNavTarget] = useState<NavTarget | null>(null);
  const [chatHistory, setChatHistory] = useState<ChatSession[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [answerOpen, setAnswerOpen] = useState(false);
  const [script, setScript] = useState<'hans' | 'hant'>('hans');

  const lang = prefs?.lang ?? 'zh';
  const t = dict(lang);
  useHant(script === 'hant' && lang === 'zh');
  const setUiLang = (v: UiLang) => {
    setScript(v === 'hant' ? 'hant' : 'hans');
    store.set('script', v === 'hant' ? 'hant' : 'hans');
    if (prefs) setPrefs({ ...prefs, lang: v === 'en' ? 'en' : 'zh' });
  };
  const safe = prefs ? prefs.safetyMode ?? (prefs.tags.includes('solo') || prefs.tags.includes('female')) : false;

  // 读取本地数据 + 登录回调提示
  useEffect(() => {
    setPrefs(store.get<Preferences>('prefs'));
    setScript(store.get<'hans' | 'hant'>('script') ?? 'hans');
    const savedPlan = store.get<Plan>('plan');
    setPlan(savedPlan);
    if (savedPlan?.days.length) setTab('today');
    setDayIdx(store.get<number>('dayIdx') ?? 0);
    setOrigin(location.origin);
    // 本机打开时：二维码换成电脑的局域网地址，同一 Wi-Fi 的手机能扫开
    if (/^(localhost|127\.|\[::1\])/.test(location.host)) {
      fetch('/api/lan')
        .then((r) => r.json())
        .then((j: { urls?: string[] }) => setLanUrl(j.urls?.[0] ?? ''))
        .catch(() => {});
    }
    // 离线缓存：只在 https 的线上环境注册（本地开发不注册，避免缓存干扰调试）
    if ('serviceWorker' in navigator && location.protocol === 'https:') {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
    setMessages(store.get<ChatMessage[]>('chat') ?? []);
    setChatHistory(store.get<ChatSession[]>('chatHistory') ?? []);
    setReady(true);
    api<Status>('/api/status').then(setStatus).catch(() => setStatus({ zhihu: false, oauth: false, llm: false, user: null }));
    const login = new URLSearchParams(location.search).get('login');
    if (login) {
      const d = dict(store.get<Preferences>('prefs')?.lang ?? 'zh');
      setToast(login === 'ok' ? d.loginOk : login === 'unconfigured' ? d.loginUnconfigured : d.loginFailed);
      history.replaceState(null, '', '/');
    }
  }, []);

  useEffect(() => { if (ready) store.set('prefs', prefs); }, [prefs, ready]);
  useEffect(() => { if (ready) store.set('plan', plan); }, [plan, ready]);
  useEffect(() => { if (ready) store.set('dayIdx', dayIdx); }, [dayIdx, ready]);
  useEffect(() => { if (ready) store.set('chatHistory', chatHistory); }, [chatHistory, ready]);
  // 切换标签时回到页面顶部（助手页会自己滚到最新消息）
  useEffect(() => {
    if (tab === 'chat') return;
    document.querySelector('.screen')?.scrollTo(0, 0);
    window.scrollTo(0, 0);
  }, [tab]);
  useEffect(() => { if (ready) store.set('chat', messages.slice(-50)); }, [messages, ready]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(''), 3200);
    return () => clearTimeout(id);
  }, [toast]);

  // 猜你想问：随偏好变化
  const tagKey = prefs?.tags.join(',') ?? '';
  useEffect(() => {
    if (!prefs) return;
    api<{ questions: SuggestedQuestion[] }>(`/api/suggest?tags=${encodeURIComponent(tagKey)}`)
      .then((r) => setSuggestions(r.questions))
      .catch(() => setSuggestions([]));
  }, [tagKey, prefs === null]); // eslint-disable-line react-hooks/exhaustive-deps

  const generate = useCallback(
    async (p: Preferences, seeds?: { seedIds: string[]; seedSources: Record<string, Source[]> }) => {
      setBusy('plan');
      try {
        const offline = forceOffline();
        // 后端 15 秒没回应就不等了
        const r = await api<{ plan: Plan }>('/api/plan', { ...post({ prefs: p, ...seeds, offline }), signal: AbortSignal.timeout(15_000) });
        setPlan(r.plan);
        setTab('plan');
      } catch {
        // 连不上后端：在浏览器里直接用团队整理的推荐路线生成，保证现场能演示
        try {
          setPlan(generatePlan(p, { ...seeds, offline: true }));
          setTab('plan');
          setToast(dict(p.lang).offlinePlan);
        } catch {
          setToast(dict(p.lang).error);
        }
      } finally {
        setBusy('');
      }
    },
    [],
  );

  /** 攻略变行程：我的知乎收藏 / 知乎攻略精选 / 粘贴攻略 → 找出提到的地点，优先排进计划本 */
  const importGuides = useCallback(
    async (base: Preferences, req: GuideRequest) => {
      setBusy('fav');
      const d = dict(base.lang);
      try {
        type SeedResp = { seedIds: string[]; seedSources: Record<string, Source[]>; tags: PrefTag[]; placeNames: { zh: string; en: string }[] };
        const r =
          req.kind === 'favorites'
            ? await api<SeedResp>('/api/favorites')
            : req.kind === 'picks'
              ? await api<SeedResp>(
                  '/api/guides',
                  post({ guides: req.guides.map((g) => ({ title: g.title, text: `${g.excerpt} ${g.places.map((p) => p.zh).join(' ')}`, url: g.url, demo: g.demo })) }),
                )
              : await api<SeedResp>('/api/guides', post({ text: req.text }));
        if (!r.seedIds.length) {
          setToast(d.favNone);
          return;
        }
        const next = { ...base, tags: Array.from(new Set([...base.tags, ...r.tags])) };
        setPrefs(next);
        setGuidesOpen(false);
        await generate(next, { seedIds: r.seedIds, seedSources: r.seedSources });
        setToast(d.gFound(r.seedIds.length, r.placeNames.slice(0, 5).map((p) => p[base.lang]).join(base.lang === 'en' ? ', ' : '、')));
      } catch (e) {
        setToast(e instanceof Error ? e.message : d.error);
      } finally {
        setBusy('');
      }
    },
    [generate],
  );

  const importPdf = useCallback(
    async (file: File) => {
      if (!plan || !prefs) return;
      setBusy('pdf');
      try {
        const fd = new FormData();
        fd.set('file', file);
        fd.set('plan', JSON.stringify(plan));
        fd.set('prefs', JSON.stringify(prefs));
        const r = await api<{ plan: Plan; items: unknown[] }>('/api/booking', { method: 'POST', body: fd });
        setPlan(r.plan);
        setToast(t.pdfDone(r.items.length));
      } catch (e) {
        setToast(e instanceof Error ? e.message : t.error);
      } finally {
        setBusy('');
      }
    },
    [plan, prefs, t],
  );

  /** 手动调整计划后（上移、下移、删除），先本地更新，再让服务端重算时间和提醒 */
  /** 手动调整计划后（排序、删除、改时间），在手机上直接重算时间和提醒，不需要联网 */
  const editPlan = useCallback(
    (next: Plan, again = true) => {
      setPlan(again && prefs ? recompute(next, prefs) : next);
    },
    [prefs],
  );

  /** 「我到了」：这一站按现在的时间开始，后面的行程自动顺延 */
  const arrive = useCallback(
    (dayIdx: number, stopId: string) => {
      if (!plan || !prefs) return;
      const d = new Date();
      const m = Math.round((d.getHours() * 60 + d.getMinutes()) / 5) * 5;
      const at = `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
      // 记下精确的到达时间和日期（写知乎回答时用），行程按取整后的时间顺延
      const exact = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      setPlan(
        recompute(
          {
            ...plan,
            days: plan.days.map((x, i) =>
              i === dayIdx
                ? { ...x, date: x.date ?? today, anchor: { stopId, at }, stops: x.stops.map((st) => (st.id === stopId ? { ...st, arrivedAt: exact } : st)) }
                : x,
            ),
          },
          prefs,
        ),
      );
      setToast(dict(prefs.lang).arrivedToast(at));
    },
    [plan, prefs],
  );

  /** 助手：新对话时把当前对话存进历史 */
  const newChat = useCallback(() => {
    setMessages((cur) => {
      if (cur.length) {
        const title = cur.find((m) => m.role === 'user')?.text.slice(0, 30) ?? '';
        setChatHistory((h) => [{ id: mid(), title, at: new Date().toISOString(), messages: cur }, ...h].slice(0, 30));
      }
      return [];
    });
  }, []);

  const send = useCallback(
    async (raw: string) => {
      if (!prefs || !raw.trim()) return;
      // 繁体输入先转成简体再处理（地点、关键词都是按简体识别的）
      const text = script === 'hant' ? toHans(raw) : raw;
      const user: ChatMessage = { id: mid(), role: 'user', text };
      const history = messages.slice(-6).map((m) => ({ role: m.role, text: m.text }));
      setMessages((m) => [...m, user]);
      setTab('chat');
      setBusy('chat');
      try {
        const r = await api<{ reply: ChatMessage; plan?: Plan; prefsPatch?: Partial<Preferences> }>('/api/chat', post({ text, prefs, plan, history }));
        if (r.plan) setPlan(r.plan);
        if (r.prefsPatch) setPrefs((p) => (p ? { ...p, ...r.prefsPatch } : p));
        setMessages((m) => [...m, r.reply]);
      } catch {
        setMessages((m) => [...m, { id: mid(), role: 'assistant', text: t.error }]);
      } finally {
        setBusy('');
      }
    },
    [prefs, plan, messages, t, script],
  );

  const logout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    setStatus((s) => (s ? { ...s, user: null } : s));
  };

  const banner = useMemo(() => (status && !status.zhihu ? t.demoMode : ''), [status, t]);

  if (!ready) return <div className="screen" />;


  const isLocal = /^(localhost|127\.|\[::1\])/.test(origin.replace(/^https?:\/\//, ''));
  /** 电脑端：左边扫码面板 + 中间一部手机；手机端：只有应用本身 */
  const stage = (screen: React.ReactNode) => (
    <div className="stage">
      <aside className="stage-info">
        <div className="brand">
          <Mascot size={44} inverse />
          <b>{t.appName}</b>
        </div>
        <h1>{t.stageTitle}</h1>
        <p>{t.stageSub}</p>
        {origin && (
          <div className="qr-card">
            <QrCode value={isLocal && lanUrl ? lanUrl : origin} label={t.qrTitle} />
            <div>
              <b>{t.qrTitle}</b>
              <p>{t.qrSub}</p>
              {isLocal && lanUrl && (
                <p className="warn">
                  {t.qrLan} <span className="qr-url">{lanUrl}</span>
                </p>
              )}
              {isLocal && !lanUrl && <p className="warn">{t.qrLocal}</p>}
            </div>
          </div>
        )}
        <Skyline className="stage-skyline" />
      </aside>
      <div className="device">
        <div className="screen">{screen}</div>
      </div>
    </div>
  );

  if (!prefs) {
    return stage(
      <>
        <Onboarding
          busy={busy}
          script={script}
          onScript={(v) => {
            setScript(v);
            store.set('script', v);
          }}
          onStart={(p) => {
            setPrefs(p);
            generate(p);
          }}
          onFromFavorites={(p) => {
            setPrefs(p);
            setTab('plan');
            setGuidesOpen(true);
          }}
          onSkip={(p) => {
            setPrefs(p);
            setTab('chat');
          }}
          canLogin={Boolean(status?.oauth)}
          user={status?.user ?? null}
        />
        {toast && <div className="toast">{toast}</div>}
      </>,
    );
  }

  const nav: [Tab, string, React.ReactNode][] = [
    ['today', t.tabToday, <IconToday key="t" />],
    ['plan', t.tabPlan, <IconPlan key="p" />],
    ['chat', t.tabChat, <IconChat key="c" />],
    ['translate', t.tabTranslate, <IconTranslate key="tr" />],
    ['discover', t.tabDiscover, <IconDiscover key="d" />],
  ];
  const actions = (
    <>
      <LangSwitch value={uiLangOf(lang, script)} onChange={setUiLang} />
      <button className={`pill ${safe ? 'on' : ''}`} onClick={() => setSheet(true)} aria-pressed={safe}>
        <IconShield /> {t.safety}
      </button>
      {status?.user ? (
        <button className="pill" onClick={logout} title={t.logout}>
          {status.user.avatar ? <img className="avatar" src={status.user.avatar} alt="" /> : status.user.name.slice(0, 1)}
        </button>
      ) : (
        <a className="pill" href="/api/auth/login">
          {t.login}
        </a>
      )}
    </>
  );

  return stage(
    <>
      <div className="body">
        {/* 手机端：顶栏 */}
        <header className="top">
          <div className="brand">
            <Mascot size={30} />
            <b>{t.appName}</b>
          </div>
          {actions}
        </header>
        {banner && <div className="banner">{banner}</div>}

        <main className={`main main-${tab}`}>
          {tab === 'today' && (
            <TodayTab
              onAnswer={() => setAnswerOpen(true)}
              t={t}
              lang={lang}
              plan={plan}
              safe={safe}
              dayIdx={dayIdx}
              onDay={setDayIdx}
              onSafety={() => setSheet(true)}
              onOpenPlan={() => setTab('plan')}
              onGenerate={() => generate(prefs)}
              onNav={setNavTarget}
              onArrive={arrive}
              onShuttleInfo={() => {
                setDiscoverSeg('info');
                setTab('discover');
              }}
              busy={busy === 'plan'}
            />
          )}
          {tab === 'chat' && (
            <ChatTab
              t={t}
              lang={lang}
              plan={plan}
              onAddPlace={(name) => send(lang === 'en' ? `add ${name.en} to my plan` : `把${name.zh}加到计划里`)}
              messages={messages}
              busy={busy === 'chat'}
              suggestions={suggestions}
              onSend={send}
              onViewPlan={() => setTab('plan')}
              onNew={newChat}
              onHistory={() => setHistoryOpen(true)}
              historyCount={chatHistory.length}
              onCopied={() => setToast(t.copied)}
            />
          )}
          {tab === 'plan' && (
            <PlanTab
              onAnswer={() => setAnswerOpen(true)}
              t={t}
              lang={lang}
              plan={plan}
              busy={busy}
              onGenerate={() => generate(prefs)}
              onImportFavorites={() => setGuidesOpen(true)}
              onImportPdf={importPdf}
              onEdit={editPlan}
              onNav={setNavTarget}
              onArrive={arrive}
              onShuttleInfo={() => {
                setDiscoverSeg('info');
                setTab('discover');
              }}
              prefs={prefs}
              onEditPrefs={() => setPrefsOpen(true)}
            />
          )}
          {tab === 'translate' && <TranslateTab lang={lang} cloud={Boolean(status?.interpret)} />}
          {tab === 'discover' && (
            <DiscoverTab
              t={t}
              lang={lang}
              plan={plan}
              prefs={prefs}
              seg={discoverSeg}
              onSeg={setDiscoverSeg}
              onAsk={send}
              onOpenPlan={(d) => {
                if (d !== undefined) setDayIdx(d);
                setTab('plan');
              }}
            />
          )}
        </main>
      </div>

      {/* 手机端：底部标签栏 */}
      <nav className="tabs" aria-label={t.appName}>
        {nav.map(([k, label, icon]) => (
          <button key={k} className={tab === k ? 'active' : ''} aria-current={tab === k ? 'page' : undefined} onClick={() => setTab(k)}>
            {icon}
            {label}
          </button>
        ))}
      </nav>

      {sheet && (
        <SafetySheet
          t={t}
          lang={lang}
          safe={safe}
          onToggle={(on) => {
            setPrefs({ ...prefs, safetyMode: on });
            setToast(on ? t.safetyOn : t.safetyOff);
            if (plan) {
              api<{ plan: Plan }>('/api/plan', post({ prefs: { ...prefs, safetyMode: on }, plan, refresh: true }))
                .then((r) => setPlan(r.plan))
                .catch(() => {});
            }
          }}
          onClose={() => setSheet(false)}
        />
      )}
      {guidesOpen && (
        <GuidesSheet
          t={t}
          lang={lang}
          busy={busy === 'fav' || busy === 'plan'}
          favMode={status?.user ? 'user' : status?.demoOwner ? 'owner' : 'demo'}
          onSubmit={(r) => importGuides(prefs, r)}
          onClose={() => setGuidesOpen(false)}
        />
      )}
      {answerOpen && plan && prefs && <AnswerSheet t={t} lang={lang} plan={plan} prefs={prefs} dayIdx={dayIdx} onClose={() => setAnswerOpen(false)} />}
      {prefsOpen && (
        <PrefsSheet
          t={t}
          lang={lang}
          prefs={prefs}
          busy={busy === 'plan'}
          onApply={async (p) => {
            setPrefs(p);
            await generate(p);
            setPrefsOpen(false);
          }}
          onClose={() => setPrefsOpen(false)}
        />
      )}
      {navTarget && <NavSheet t={t} lang={lang} target={navTarget} onClose={() => setNavTarget(null)} />}
      {historyOpen && (
        <HistorySheet
          t={t}
          lang={lang}
          sessions={chatHistory}
          onOpen={(id) => {
            const target = chatHistory.find((h) => h.id === id);
            if (!target) return;
            // 继续以前的对话：当前对话先存进历史
            const rest = chatHistory.filter((h) => h.id !== id);
            const cur = messages.length
              ? [{ id: mid(), title: messages.find((m) => m.role === 'user')?.text.slice(0, 30) ?? '', at: new Date().toISOString(), messages }]
              : [];
            setChatHistory([...cur, ...rest].slice(0, 30));
            setMessages(target.messages);
            setHistoryOpen(false);
          }}
          onDelete={(id) => setChatHistory((h) => h.filter((x) => x.id !== id))}
          onClear={() => setChatHistory([])}
          onClose={() => setHistoryOpen(false)}
        />
      )}
      {toast && <div className="toast">{toast}</div>}
    </>,
  );
}
