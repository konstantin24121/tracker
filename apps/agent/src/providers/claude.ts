import { z } from 'zod';
import type { ConversationMessage } from '@tacker/shared';
import { ProviderError } from './errors.js';
import { joinUrl, providerFetch, readJson } from './http.js';

const ANTHROPIC_VERSION = '2026-10-21';

const MessageResponse = z.object({
  content: z.array(
    z.object({
      type: z.string(),
      text: z.string().optional(),
    }),
  ),
});

function headers(apiToken: string): Record<string, string> {
  return {
    'content-type': 'application/json',
    'x-api-key': apiToken,
    'anthropic-version': ANTHROPIC_VERSION,
  };
}

export async function verifyClaudeToken(baseUrl: string, apiToken: string): Promise<string | null> {
  const response = await providerFetch(joinUrl(baseUrl, '/v1/models'), {
    headers: headers(apiToken),
  });
  if (response.status === 401 || response.status === 403) {
    throw new ProviderError(response.status, 'Claude отклонил API-токен');
  }
  if (!response.ok) {
    throw new ProviderError(response.status, 'Claude временно недоступен');
  }
  await readJson(response);
  return null;
}

export async function chatClaude(input: {
  baseUrl: string;
  apiToken: string;
  model: string;
  system: string;
  messages: ConversationMessage[];
}): Promise<string> {
  const response = await providerFetch(joinUrl(input.baseUrl, '/v1/messages'), {
    method: 'POST',
    headers: headers(input.apiToken),
    timeoutMs: 90_000,
    body: JSON.stringify({
      model: input.model,
      max_tokens: 4096,
      system: input.system,
      messages: input.messages.map((message) => ({
        role: message.role,
        content: message.content,
      })),
    }),
  });
  if (response.status === 401 || response.status === 403) {
    throw new ProviderError(response.status, 'Claude отклонил API-токен');
  }
  if (!response.ok) {
    throw new ProviderError(response.status, 'Claude не смог ответить');
  }
  const parsed = MessageResponse.safeParse(await readJson(response));
  const text = parsed.success
    ? parsed.data.content
        .filter((block) => block.type === 'text' && block.text)
        .map((block) => block.text)
        .join('\n')
        .trim()
    : '';
  if (!text) throw new ProviderError(502, 'Claude вернул пустой ответ');
  return text;
}
