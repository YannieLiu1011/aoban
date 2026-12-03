/**
 * 通用大模型（OpenAI 兼容接口）—— 只用于知乎没有的能力：
 * 识别「改计划」类指令、从订单文本里抽取字段。
 * 未配置 LLM_API_KEY 时返回 null，调用方使用规则兜底。
 */
export const LLM_CONFIGURED = Boolean(process.env.LLM_API_KEY);

export async function llm(
  messages: { role: 'system' | 'user' | 'assistant'; content: string }[],
  opts: { json?: boolean; maxTokens?: number } = {},
): Promise<string | null> {
  if (!LLM_CONFIGURED) return null;
  try {
    const res = await fetch(`${process.env.LLM_BASE_URL || 'https://api.deepseek.com/v1'}/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.LLM_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: process.env.LLM_MODEL || 'deepseek-chat',
        messages,
        temperature: 0.2,
        max_tokens: opts.maxTokens ?? 800,
        ...(opts.json ? { response_format: { type: 'json_object' } } : {}),
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    return json.choices?.[0]?.message?.content ?? null;
  } catch {
    return null;
  }
}

export async function llmJson<T>(system: string, user: string): Promise<T | null> {
  const out = await llm(
    [
      { role: 'system', content: `${system}\n只输出一个 JSON 对象，不要输出其他文字。` },
      { role: 'user', content: user },
    ],
    { json: true },
  );
  if (!out) return null;
  try {
    return JSON.parse(out.replace(/^```(json)?|```$/g, '').trim()) as T;
  } catch {
    return null;
  }
}

/**
 * 把回答压成要点卡用的小模型：优先通用大模型，没有就用阿里云百炼（千问）。
 * 超时很短，拿不到就让调用方走规则版本。
 */
export async function llmQuick(system: string, user: string, timeoutMs = 7000): Promise<string | null> {
  const useLlm = LLM_CONFIGURED;
  const key = useLlm ? process.env.LLM_API_KEY : process.env.DASHSCOPE_API_KEY;
  if (!key) return null;
  const base = useLlm
    ? process.env.LLM_BASE_URL || 'https://api.deepseek.com/v1'
    : (process.env.DASHSCOPE_BASE_URL || 'https://dashscope.aliyuncs.com/compatible-mode/v1').replace(/\/$/, '');
  const model = useLlm ? process.env.LLM_MODEL || 'deepseek-chat' : process.env.DASHSCOPE_CHAT_MODEL || 'qwen-plus';
  try {
    const res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: `${system}\n只输出一个 JSON 对象，不要输出其他文字。` },
          { role: 'user', content: user },
        ],
        temperature: 0.1,
        max_tokens: 500,
        response_format: { type: 'json_object' },
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    return json.choices?.[0]?.message?.content ?? null;
  } catch {
    return null;
  }
}
