import { DASHSCOPE_CONFIGURED } from '@/lib/aliyun';
import { json } from '@/lib/http';
import { LLM_CONFIGURED } from '@/lib/llm';
import { currentSession, OAUTH_CONFIGURED } from '@/lib/session';
import { quota, ZHIHU_CONFIGURED } from '@/lib/zhihu';

export const dynamic = 'force-dynamic';

/** 当前配置状态、登录用户、知乎额度（额度结果缓存 5 分钟，不消耗业务额度） */
export async function GET(req: Request) {
  const session = await currentSession(req);
  const q = await quota().catch(() => []);
  return json({
    zhihu: ZHIHU_CONFIGURED,
    oauth: OAUTH_CONFIGURED,
    llm: LLM_CONFIGURED,
    interpret: DASHSCOPE_CONFIGURED,
    demoOwner: ZHIHU_CONFIGURED && process.env.DEMO_OWNER_FAVORITES === 'true',
    user: session?.u ?? null,
    quota: q,
  });
}
