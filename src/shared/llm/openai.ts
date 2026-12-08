import OpenAI from 'openai';

export interface OpenAIOptions {
  apiKey: string;
  baseURL?: string;
  organization?: string;
  maxRetries?: number;
  timeoutMs?: number;
}

export function makeOpenAIClient(opts: OpenAIOptions): OpenAI {
  const client = new OpenAI({
    apiKey: opts.apiKey,
    baseURL: opts.baseURL,
    organization: opts.organization,
    maxRetries: opts.maxRetries ?? 3,
    timeout: opts.timeoutMs ?? 45_000
  } as any);
  return client;
}

export async function simpleChat(
  client: OpenAI,
  model: string,
  userText: string,
  opts?: { signal?: AbortSignal }
): Promise<{ text: string; usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number } }> {
  try {
    const res = await client.chat.completions.create({
      model,
      messages: [{ role: 'user', content: userText }],
      signal: opts?.signal as any
    } as any);
    const choice = res.choices?.[0]?.message?.content ?? '';
    return { text: choice ?? '', usage: res.usage };
  } catch (err: any) {
    // Propagate after tagging common rate limits/5xx
    if (err?.status && (err.status === 429 || err.status >= 500)) {
      err.retryable = true;
    }
    throw err;
  }
}
