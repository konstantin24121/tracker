import { z } from 'zod';
import { ProviderError } from './errors.js';
import { joinUrl, providerFetch, readJson } from './http.js';
import type { ChatCompletion, ChatTurn } from './types.js';
import { readProviderUsage } from './usage.js';

const ChatResponse = z.object({
  choices: z.array(
    z.object({
      message: z.object({
        content: z.string().nullable().optional(),
        reasoning: z.string().nullable().optional(),
        reasoning_content: z.string().nullable().optional(),
      }),
    }),
  ),
  usage: z
    .object({
      prompt_tokens: z.number().optional(),
      completion_tokens: z.number().optional(),
    })
    .optional(),
});

function headers(apiToken: string): Record<string, string> {
  return {
    'content-type': 'application/json',
    authorization: `Bearer ${apiToken}`,
  };
}

export async function verifyOpenAiToken(baseUrl: string, apiToken: string): Promise<string | null> {
  const response = await providerFetch(joinUrl(baseUrl, '/models'), {
    headers: headers(apiToken),
  });
  if (response.status === 401 || response.status === 403) {
    throw new ProviderError(response.status, 'OpenAI отклонил API-токен');
  }
  if (response.status === 404) {
    const probe = await providerFetch(joinUrl(baseUrl, '/chat/completions'), {
      method: 'POST',
      headers: headers(apiToken),
      body: JSON.stringify({
        model: 'gpt-4.1',
        messages: [{ role: 'user', content: 'ping' }],
        max_tokens: 1,
      }),
    });
    if (probe.status === 401 || probe.status === 403) {
      throw new ProviderError(probe.status, 'OpenAI отклонил API-токен');
    }
    if (!probe.ok && probe.status !== 400) {
      throw new ProviderError(probe.status, 'OpenAI временно недоступен');
    }
    return null;
  }
  if (!response.ok) {
    throw new ProviderError(response.status, 'OpenAI временно недоступен');
  }
  await readJson(response);
  return null;
}

export async function chatOpenAi(input: {
  baseUrl: string;
  apiToken: string;
  model: string;
  system: string;
  messages: ChatTurn[];
}): Promise<Omit<ChatCompletion, 'cursorAgentId'>> {
  const started = Date.now();
  const response = await providerFetch(joinUrl(input.baseUrl, '/chat/completions'), {
    method: 'POST',
    headers: headers(input.apiToken),
    timeoutMs: 120_000,
    body: JSON.stringify({
      model: input.model,
      messages: [
        { role: 'system', content: input.system },
        ...input.messages.map((message) => ({
          role: message.role,
          content: message.content,
        })),
      ],
    }),
  });
  if (response.status === 401 || response.status === 403) {
    throw new ProviderError(response.status, 'OpenAI отклонил API-токен');
  }
  if (!response.ok) {
    throw new ProviderError(response.status, 'OpenAI не смог ответить');
  }
  const payload = await readJson(response);
  const parsed = ChatResponse.safeParse(payload);
  const message = parsed.success ? parsed.data.choices[0]?.message : undefined;
  const text = (message?.content ?? '').trim();
  if (!text) throw new ProviderError(502, 'OpenAI вернул пустой ответ');
  const thinking = (message?.reasoning ?? message?.reasoning_content ?? '').trim();
  return {
    text,
    thinking: thinking || null,
    thinkingSignature: null,
    thinkingDurationMs: Date.now() - started,
    usage: readProviderUsage(response.headers, payload),
  };
}
