import { z } from 'zod';
import { ProviderError, throwIfAborted } from './errors.js';
import { joinUrl, providerFetch, readJson } from './http.js';
import type { ChatCompletion, ChatTurn } from './types.js';
import { readProviderUsage } from './usage.js';

const ANTHROPIC_VERSION = '2026-10-21';

const MessageResponse = z.object({
  content: z.array(
    z.object({
      type: z.string(),
      text: z.string().optional(),
      thinking: z.string().optional(),
      signature: z.string().optional(),
    }),
  ),
  usage: z
    .object({
      input_tokens: z.number().optional(),
      output_tokens: z.number().optional(),
    })
    .optional(),
});

async function readErrorDetail(response: Response): Promise<string> {
  const text = await response.text().catch(() => '');
  try {
    const payload = JSON.parse(text) as { error?: { message?: unknown } };
    if (typeof payload.error?.message === 'string' && payload.error.message.trim()) {
      return payload.error.message.trim();
    }
  } catch {
    // keep the raw provider text
  }
  return text.slice(0, 800);
}

function headers(apiToken: string): Record<string, string> {
  return {
    'content-type': 'application/json',
    'x-api-key': apiToken,
    'anthropic-version': ANTHROPIC_VERSION,
  };
}

const ClaudeModelsResponse = z.object({
  data: z.array(
    z.object({
      id: z.string(),
      display_name: z.string().optional(),
      type: z.string().optional(),
    }),
  ),
});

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

export async function listClaudeModels(
  baseUrl: string,
  apiToken: string,
): Promise<Array<{ id: string; label: string }>> {
  const response = await providerFetch(joinUrl(baseUrl, '/v1/models'), {
    headers: headers(apiToken),
  });
  if (response.status === 401 || response.status === 403) {
    throw new ProviderError(response.status, 'Claude отклонил API-токен');
  }
  if (!response.ok) {
    throw new ProviderError(response.status, 'Claude временно недоступен');
  }
  const parsed = ClaudeModelsResponse.safeParse(await readJson(response));
  if (!parsed.success) throw new ProviderError(502, 'Claude вернул неожиданный список моделей');
  return parsed.data.data
    .filter((item) => !item.type || item.type === 'model')
    .map((item) => ({ id: item.id, label: item.display_name?.trim() || item.id }));
}

function toClaudeContent(turn: ChatTurn): string | Array<Record<string, string>> {
  if (turn.role === 'assistant' && turn.thinkingSignature) {
    const blocks: Array<Record<string, string>> = [
      {
        type: 'thinking',
        thinking: turn.thinking ?? '',
        signature: turn.thinkingSignature,
      },
    ];
    if (turn.content) blocks.push({ type: 'text', text: turn.content });
    return blocks;
  }
  return turn.content;
}

const TRANSCRIBE_PROMPT =
  'Transcribe the speech exactly. Keep the original language, including mixed Russian and English. Return only the spoken words. If there is no speech, return an empty string.';

export async function transcribeClaude(input: {
  baseUrl: string;
  apiToken: string;
  model: string;
  mimeType: string;
  audio: Buffer;
}): Promise<string> {
  const response = await providerFetch(joinUrl(input.baseUrl, '/v1/messages'), {
    method: 'POST',
    headers: headers(input.apiToken),
    timeoutMs: 60_000,
    body: JSON.stringify({
      model: input.model,
      max_tokens: 1024,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: TRANSCRIBE_PROMPT },
            {
              type: 'audio',
              source: {
                type: 'base64',
                media_type: input.mimeType,
                data: input.audio.toString('base64'),
              },
            },
          ],
        },
      ],
    }),
  });
  if (response.status === 401 || response.status === 403) {
    throw new ProviderError(response.status, 'Claude отклонил API-токен');
  }
  if (!response.ok) {
    const detail = await readErrorDetail(response);
    throw new ProviderError(
      response.status,
      detail.trim() || 'Claude не смог расшифровать запись',
    );
  }
  const parsed = MessageResponse.safeParse(await readJson(response));
  if (!parsed.success) throw new ProviderError(502, 'Claude вернул неожиданный ответ расшифровки');
  return parsed.data.content
    .filter((block) => block.type === 'text' && block.text)
    .map((block) => block.text ?? '')
    .join('')
    .trim();
}

export async function chatClaude(input: {
  baseUrl: string;
  apiToken: string;
  model: string;
  system: string;
  messages: ChatTurn[];
  signal?: AbortSignal;
}): Promise<Omit<ChatCompletion, 'cursorAgentId'>> {
  const started = Date.now();
  throwIfAborted(input.signal);
  const response = await providerFetch(joinUrl(input.baseUrl, '/v1/messages'), {
    method: 'POST',
    headers: headers(input.apiToken),
    timeoutMs: 120_000,
    signal: input.signal,
    body: JSON.stringify({
      model: input.model,
      max_tokens: 16_000,
      thinking: { type: 'adaptive', display: 'summarized' },
      system: input.system,
      messages: input.messages.map((message) => ({
        role: message.role,
        content: toClaudeContent(message),
      })),
    }),
  });
  if (response.status === 401 || response.status === 403) {
    throw new ProviderError(response.status, 'Claude отклонил API-токен');
  }
  if (response.status === 400) {
    const detail = await readErrorDetail(response);
    if (/thinking|budget_tokens|adaptive/i.test(detail)) {
      return chatClaudeWithoutThinking(input, started);
    }
    throw new ProviderError(response.status, 'Claude не смог ответить');
  }
  if (!response.ok) {
    throw new ProviderError(response.status, 'Claude не смог ответить');
  }
  const payload = await readJson(response);
  const parsed = MessageResponse.safeParse(payload);
  if (!parsed.success) throw new ProviderError(502, 'Claude вернул неожиданный ответ');

  const thinkingBlocks = parsed.data.content.filter((block) => block.type === 'thinking');
  const thinking = thinkingBlocks
    .map((block) => block.thinking?.trim() ?? '')
    .filter(Boolean)
    .join('\n\n');
  const thinkingSignature =
    [...thinkingBlocks].reverse().find((block) => block.signature)?.signature ?? null;
  const text = parsed.data.content
    .filter((block) => block.type === 'text' && block.text)
    .map((block) => block.text)
    .join('\n')
    .trim();
  if (!text) throw new ProviderError(502, 'Claude вернул пустой ответ');
  return {
    text,
    thinking: thinking || null,
    thinkingSignature,
    thinkingDurationMs: Date.now() - started,
    usage: readProviderUsage(response.headers, payload),
  };
}

async function chatClaudeWithoutThinking(
  input: {
    baseUrl: string;
    apiToken: string;
    model: string;
    system: string;
    messages: ChatTurn[];
    signal?: AbortSignal;
  },
  started: number,
): Promise<Omit<ChatCompletion, 'cursorAgentId'>> {
  throwIfAborted(input.signal);
  const response = await providerFetch(joinUrl(input.baseUrl, '/v1/messages'), {
    method: 'POST',
    headers: headers(input.apiToken),
    timeoutMs: 120_000,
    signal: input.signal,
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
  const payload = await readJson(response);
  const parsed = MessageResponse.safeParse(payload);
  const text = parsed.success
    ? parsed.data.content
        .filter((block) => block.type === 'text' && block.text)
        .map((block) => block.text)
        .join('\n')
        .trim()
    : '';
  if (!text) throw new ProviderError(502, 'Claude вернул пустой ответ');
  return {
    text,
    thinking: null,
    thinkingSignature: null,
    thinkingDurationMs: Date.now() - started,
    usage: readProviderUsage(response.headers, payload),
  };
}
