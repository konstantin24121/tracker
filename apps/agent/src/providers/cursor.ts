import { z } from 'zod';
import { abortError, isAbortError, ProviderError, throwIfAborted } from './errors.js';
import { joinUrl, providerFetch, readJson, sleep } from './http.js';

const MeResponse = z.object({
  email: z.string().optional(),
  name: z.string().optional(),
  apiKeyName: z.string().optional(),
});

const CreateAgentResponse = z.object({
  agent: z.object({ id: z.string() }),
  run: z.object({ id: z.string() }),
});

const CreateRunResponse = z.object({
  run: z.object({ id: z.string() }).optional(),
  id: z.string().optional(),
});

const RunResponse = z.object({
  id: z.string(),
  status: z.string(),
  result: z.string().nullable().optional(),
});

const ModelsResponse = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      name: z.string().optional(),
      displayName: z.string().optional(),
      aliases: z.array(z.string()).optional(),
    }),
  ),
});

const CursorErrorResponse = z.object({
  error: z
    .object({
      code: z.string().optional(),
      message: z.string().optional(),
    })
    .optional(),
});

function headers(apiToken: string): Record<string, string> {
  return {
    'content-type': 'application/json',
    authorization: `Bearer ${apiToken}`,
  };
}

async function readCursorError(response: Response): Promise<{ code?: string; message?: string }> {
  const parsed = CursorErrorResponse.safeParse(await readJson(response));
  return parsed.success ? (parsed.data.error ?? {}) : {};
}

function cursorFailure(status: number, fallback: string, detail: { message?: string }): ProviderError {
  return new ProviderError(status, detail.message ? `${fallback}: ${detail.message}` : fallback);
}

export async function listCursorModels(
  baseUrl: string,
  apiToken: string,
): Promise<Array<{ id: string; label: string }>> {
  const response = await providerFetch(joinUrl(baseUrl, '/v1/models'), {
    headers: headers(apiToken),
  });
  if (response.status === 401 || response.status === 403) {
    throw new ProviderError(response.status, 'Cursor отклонил API-токен');
  }
  if (!response.ok) {
    throw new ProviderError(response.status, 'Cursor временно недоступен');
  }
  const parsed = ModelsResponse.safeParse(await readJson(response));
  if (!parsed.success) throw new ProviderError(502, 'Cursor вернул неожиданный список моделей');
  return parsed.data.items.map((item) => ({
    id: item.id,
    label: item.displayName?.trim() || item.name?.trim() || item.id,
  }));
}

async function resolveCursorModelId(
  baseUrl: string,
  apiToken: string,
  preferred: string | null,
): Promise<string | null> {
  if (preferred) return preferred;
  const items = await listCursorModels(baseUrl, apiToken).catch(() => []);
  return items[0]?.id ?? null;
}

function cursorChatBody(prompt: string, modelId: string | null): string {
  return JSON.stringify({
    prompt: { text: prompt },
    mode: 'plan',
    ...(modelId ? { model: { id: modelId } } : {}),
  });
}

export async function verifyCursorToken(baseUrl: string, apiToken: string): Promise<string | null> {
  const response = await providerFetch(joinUrl(baseUrl, '/v1/me'), {
    headers: headers(apiToken),
  });
  if (response.status === 401 || response.status === 403) {
    throw new ProviderError(response.status, 'Cursor отклонил API-токен');
  }
  if (!response.ok) {
    throw new ProviderError(response.status, 'Cursor временно недоступен');
  }
  const parsed = MeResponse.safeParse(await readJson(response));
  if (!parsed.success) return null;
  return parsed.data.email ?? parsed.data.name ?? parsed.data.apiKeyName ?? null;
}

async function cancelCursorRun(input: {
  baseUrl: string;
  apiToken: string;
  agentId: string;
  runId: string;
}): Promise<void> {
  await providerFetch(
    joinUrl(input.baseUrl, `/v1/agents/${input.agentId}/runs/${input.runId}/cancel`),
    {
      method: 'POST',
      headers: headers(input.apiToken),
    },
  ).catch(() => undefined);
}

async function waitForRun(input: {
  baseUrl: string;
  apiToken: string;
  agentId: string;
  runId: string;
  timeoutMs: number;
  signal?: AbortSignal;
}): Promise<string> {
  const deadline = Date.now() + input.timeoutMs;
  while (Date.now() < deadline) {
    throwIfAborted(input.signal, input.agentId);
    const response = await providerFetch(
      joinUrl(input.baseUrl, `/v1/agents/${input.agentId}/runs/${input.runId}`),
      { headers: headers(input.apiToken), signal: input.signal },
    );
    if (response.status === 401 || response.status === 403) {
      throw new ProviderError(response.status, 'Cursor отклонил API-токен');
    }
    if (!response.ok) {
      throw new ProviderError(response.status, 'Cursor не вернул статус запуска');
    }
    const parsed = RunResponse.safeParse(await readJson(response));
    if (!parsed.success) throw new ProviderError(502, 'Cursor вернул неожиданный статус');
    if (parsed.data.status === 'FINISHED') {
      const text = parsed.data.result?.trim() ?? '';
      if (!text) throw new ProviderError(502, 'Cursor вернул пустой ответ');
      return text;
    }
    if (parsed.data.status === 'CANCELLED' && input.signal?.aborted) {
      throw abortError(input.agentId);
    }
    if (['ERROR', 'CANCELLED', 'EXPIRED'].includes(parsed.data.status)) {
      throw new ProviderError(502, 'Cursor не смог завершить ответ');
    }
    await sleep(2000, input.signal);
  }
  throw new ProviderError(504, 'Cursor не успел ответить');
}

async function abortCursorRun(input: {
  baseUrl: string;
  apiToken: string;
  agentId: string | null;
  runId: string | null;
}): Promise<never> {
  if (input.agentId && input.runId) {
    await cancelCursorRun({
      baseUrl: input.baseUrl,
      apiToken: input.apiToken,
      agentId: input.agentId,
      runId: input.runId,
    });
  }
  throw abortError(input.agentId);
}

export async function chatCursor(input: {
  baseUrl: string;
  apiToken: string;
  prompt: string;
  cursorAgentId: string | null;
  timeoutMs: number;
  model?: string | null;
  busyRetries?: number;
  modelRetried?: boolean;
  signal?: AbortSignal;
}): Promise<{
  text: string;
  thinking: string | null;
  thinkingSignature: string | null;
  thinkingDurationMs: number;
  cursorAgentId: string;
  usage: null;
}> {
  const started = Date.now();
  throwIfAborted(input.signal, input.cursorAgentId);
  const modelId = await resolveCursorModelId(input.baseUrl, input.apiToken, input.model ?? null);
  if (!input.cursorAgentId) {
    const response = await providerFetch(joinUrl(input.baseUrl, '/v1/agents'), {
      method: 'POST',
      headers: headers(input.apiToken),
      body: cursorChatBody(input.prompt, modelId),
      signal: input.signal,
    });
    if (response.status === 401 || response.status === 403) {
      throw new ProviderError(response.status, 'Cursor отклонил API-токен');
    }
    if (!response.ok) {
      const detail = await readCursorError(response);
      if (detail.code === 'invalid_model' && !input.model && !input.modelRetried) {
        return chatCursor({ ...input, model: null, modelRetried: true });
      }
      throw cursorFailure(response.status, 'Cursor не смог начать диалог', detail);
    }
    const parsed = CreateAgentResponse.safeParse(await readJson(response));
    if (!parsed.success) throw new ProviderError(502, 'Cursor вернул неожиданный ответ');
    if (input.signal?.aborted) {
      await abortCursorRun({
        baseUrl: input.baseUrl,
        apiToken: input.apiToken,
        agentId: parsed.data.agent.id,
        runId: parsed.data.run.id,
      });
    }
    const text = await waitForRun({
      baseUrl: input.baseUrl,
      apiToken: input.apiToken,
      agentId: parsed.data.agent.id,
      runId: parsed.data.run.id,
      timeoutMs: input.timeoutMs,
      signal: input.signal,
    }).catch(async (error: unknown) => {
      if (isAbortError(error) || input.signal?.aborted) {
        await abortCursorRun({
          baseUrl: input.baseUrl,
          apiToken: input.apiToken,
          agentId: parsed.data.agent.id,
          runId: parsed.data.run.id,
        });
      }
      throw error;
    });
    return {
      text,
      thinking: null,
      thinkingSignature: null,
      thinkingDurationMs: Date.now() - started,
      cursorAgentId: parsed.data.agent.id,
      usage: null,
    };
  }

  const response = await providerFetch(
    joinUrl(input.baseUrl, `/v1/agents/${input.cursorAgentId}/runs`),
    {
      method: 'POST',
      headers: headers(input.apiToken),
      body: cursorChatBody(input.prompt, modelId),
      signal: input.signal,
    },
  );
  if (response.status === 401 || response.status === 403) {
    throw new ProviderError(response.status, 'Cursor отклонил API-токен');
  }
  if (response.status === 404) {
    return chatCursor({ ...input, cursorAgentId: null });
  }
  if (response.status === 409) {
    const retries = input.busyRetries ?? 0;
    if (retries >= 8) {
      throw new ProviderError(409, 'Cursor ещё отвечает на предыдущее сообщение');
    }
    await sleep(2000, input.signal);
    return chatCursor({ ...input, busyRetries: retries + 1 });
  }
  if (!response.ok) {
    const detail = await readCursorError(response);
    if (detail.code === 'invalid_model' && !input.model && !input.modelRetried) {
      return chatCursor({ ...input, model: null, modelRetried: true });
    }
    throw cursorFailure(response.status, 'Cursor не смог продолжить диалог', detail);
  }
  const parsed = CreateRunResponse.safeParse(await readJson(response));
  const runId = parsed.success ? (parsed.data.run?.id ?? parsed.data.id) : undefined;
  if (!runId) throw new ProviderError(502, 'Cursor вернул неожиданный ответ');
  if (input.signal?.aborted) {
    await abortCursorRun({
      baseUrl: input.baseUrl,
      apiToken: input.apiToken,
      agentId: input.cursorAgentId,
      runId,
    });
  }
  const text = await waitForRun({
    baseUrl: input.baseUrl,
    apiToken: input.apiToken,
    agentId: input.cursorAgentId,
    runId,
    timeoutMs: input.timeoutMs,
    signal: input.signal,
  }).catch(async (error: unknown) => {
    if (isAbortError(error) || input.signal?.aborted) {
      await abortCursorRun({
        baseUrl: input.baseUrl,
        apiToken: input.apiToken,
        agentId: input.cursorAgentId,
        runId,
      });
    }
    throw error;
  });
  return {
    text,
    thinking: null,
    thinkingSignature: null,
    thinkingDurationMs: Date.now() - started,
    cursorAgentId: input.cursorAgentId,
    usage: null,
  };
}

export function buildCursorPrompt(input: {
  system: string;
  history: { role: string; content: string }[];
  latestUserMessage: string;
  isFollowUp: boolean;
}): string {
  if (input.isFollowUp) return input.latestUserMessage;
  const history = input.history
    .map((message) => `${message.role === 'user' ? 'User' : 'Assistant'}: ${message.content}`)
    .join('\n\n');
  return [input.system, history, `User: ${input.latestUserMessage}`].filter(Boolean).join('\n\n');
}
