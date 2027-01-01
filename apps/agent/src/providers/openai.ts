import { z } from 'zod';
import { ProviderError, throwIfAborted } from './errors.js';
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

const OpenAiModelsResponse = z.object({
  data: z.array(
    z.object({
      id: z.string(),
    }),
  ),
});

function isOpenAiChatModel(id: string): boolean {
  const value = id.toLowerCase();
  if (
    /(embedding|whisper|tts|dall-e|moderation|transcribe|realtime|audio|image|search|davinci|babbage|curie|ada)/.test(
      value,
    )
  ) {
    return false;
  }
  return /^(gpt-|o[1-9]|chatgpt-|ft:gpt)/.test(value) || value.includes('gpt');
}

export async function resolveOpenAiTranscribeModel(
  baseUrl: string,
  apiToken: string,
): Promise<string> {
  const response = await providerFetch(joinUrl(baseUrl, '/models'), {
    headers: headers(apiToken),
  });
  if (response.status === 401 || response.status === 403) {
    throw new ProviderError(response.status, 'OpenAI отклонил API-токен');
  }
  if (!response.ok) return 'whisper-1';
  const parsed = OpenAiModelsResponse.safeParse(await readJson(response));
  if (!parsed.success) return 'whisper-1';
  return parsed.data.data.find((item) => /whisper|transcribe/i.test(item.id))?.id ?? 'whisper-1';
}

export async function listOpenAiModels(
  baseUrl: string,
  apiToken: string,
): Promise<Array<{ id: string; label: string }>> {
  const response = await providerFetch(joinUrl(baseUrl, '/models'), {
    headers: headers(apiToken),
  });
  if (response.status === 401 || response.status === 403) {
    throw new ProviderError(response.status, 'OpenAI отклонил API-токен');
  }
  if (!response.ok) {
    throw new ProviderError(response.status, 'OpenAI временно недоступен');
  }
  const parsed = OpenAiModelsResponse.safeParse(await readJson(response));
  if (!parsed.success) throw new ProviderError(502, 'OpenAI вернул неожиданный список моделей');
  const chat = parsed.data.data.filter((item) => isOpenAiChatModel(item.id));
  const items = chat.length > 0 ? chat : parsed.data.data;
  return items.map((item) => ({ id: item.id, label: item.id }));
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
  signal?: AbortSignal;
}): Promise<Omit<ChatCompletion, 'cursorAgentId'>> {
  const started = Date.now();
  throwIfAborted(input.signal);
  const response = await providerFetch(joinUrl(input.baseUrl, '/chat/completions'), {
    method: 'POST',
    headers: headers(input.apiToken),
    timeoutMs: 120_000,
    signal: input.signal,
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

const TRANSCRIBE_PROMPT =
  'Transcribe the speech exactly. Keep the original language, including mixed Russian and English. Return only the spoken words. If there is no speech, return an empty string.';

const TRANSCRIBE_FILENAMES: Record<string, string> = {
  'audio/wav': 'audio.wav',
  'audio/webm': 'audio.webm',
  'audio/ogg': 'audio.ogg',
  'audio/mpeg': 'audio.mp3',
  'audio/mp4': 'audio.mp4',
};

async function readOpenAiError(response: Response): Promise<string> {
  const payload = await readJson(response);
  if (payload && typeof payload === 'object' && 'error' in payload) {
    const error = (payload as { error?: { message?: unknown } }).error;
    if (typeof error?.message === 'string' && error.message.trim()) return error.message.trim();
  }
  return 'OpenAI не смог расшифровать запись';
}

function audioFormat(mimeType: string): 'wav' | 'mp3' {
  return mimeType === 'audio/mpeg' ? 'mp3' : 'wav';
}

export async function transcribeOpenAi(input: {
  baseUrl: string;
  apiToken: string;
  model: string;
  mimeType: string;
  audio: Buffer;
}): Promise<string> {
  if (/whisper|transcribe/i.test(input.model)) {
    return transcribeOpenAiFile(input);
  }
  try {
    return await transcribeOpenAiChat(input);
  } catch (error) {
    if (error instanceof ProviderError && error.status === 400) {
      return transcribeOpenAiFile(input);
    }
    throw error;
  }
}

async function transcribeOpenAiChat(input: {
  baseUrl: string;
  apiToken: string;
  model: string;
  mimeType: string;
  audio: Buffer;
}): Promise<string> {
  const response = await providerFetch(joinUrl(input.baseUrl, '/chat/completions'), {
    method: 'POST',
    headers: headers(input.apiToken),
    timeoutMs: 60_000,
    body: JSON.stringify({
      model: input.model,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: TRANSCRIBE_PROMPT },
            {
              type: 'input_audio',
              input_audio: {
                data: input.audio.toString('base64'),
                format: audioFormat(input.mimeType),
              },
            },
          ],
        },
      ],
    }),
  });
  if (response.status === 401 || response.status === 403) {
    throw new ProviderError(response.status, 'OpenAI отклонил API-токен');
  }
  if (!response.ok) {
    throw new ProviderError(response.status, await readOpenAiError(response));
  }
  const parsed = ChatResponse.safeParse(await readJson(response));
  return (parsed.success ? parsed.data.choices[0]?.message.content : '')?.trim() ?? '';
}

async function transcribeOpenAiFile(input: {
  baseUrl: string;
  apiToken: string;
  model: string;
  mimeType: string;
  audio: Buffer;
}): Promise<string> {
  const body = new FormData();
  body.append(
    'file',
    new Blob([new Uint8Array(input.audio)], { type: input.mimeType }),
    TRANSCRIBE_FILENAMES[input.mimeType] ?? 'audio.wav',
  );
  body.append('model', input.model);
  const response = await providerFetch(joinUrl(input.baseUrl, '/audio/transcriptions'), {
    method: 'POST',
    headers: { authorization: `Bearer ${input.apiToken}` },
    body,
    timeoutMs: 60_000,
  });
  if (response.status === 401 || response.status === 403) {
    throw new ProviderError(response.status, 'OpenAI отклонил API-токен');
  }
  if (!response.ok) {
    throw new ProviderError(response.status, await readOpenAiError(response));
  }
  const parsed = z.object({ text: z.string() }).safeParse(await readJson(response));
  if (!parsed.success) throw new ProviderError(502, 'OpenAI вернул неожиданный ответ расшифровки');
  return parsed.data.text.trim();
}
