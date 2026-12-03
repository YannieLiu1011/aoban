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
