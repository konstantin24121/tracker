import { z } from 'zod';
import { ProviderError } from './errors.js';
import { joinUrl, providerFetch, readJson } from './http.js';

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

function headers(apiToken: string): Record<string, string> {
  return {
    'content-type': 'application/json',
    authorization: `Bearer ${apiToken}`,
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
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

async function waitForRun(input: {
  baseUrl: string;
  apiToken: string;
  agentId: string;
  runId: string;
  timeoutMs: number;
}): Promise<string> {
  const deadline = Date.now() + input.timeoutMs;
  while (Date.now() < deadline) {
    const response = await providerFetch(
      joinUrl(input.baseUrl, `/v1/agents/${input.agentId}/runs/${input.runId}`),
      { headers: headers(input.apiToken) },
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
    if (['ERROR', 'CANCELLED', 'EXPIRED'].includes(parsed.data.status)) {
      throw new ProviderError(502, 'Cursor не смог завершить ответ');
    }
    await sleep(2000);
  }
  throw new ProviderError(504, 'Cursor не успел ответить');
}

export async function chatCursor(input: {
  baseUrl: string;
  apiToken: string;
  prompt: string;
  cursorAgentId: string | null;
  timeoutMs: number;
  busyRetries?: number;
}): Promise<{
  text: string;
  thinking: string | null;
  thinkingSignature: string | null;
  thinkingDurationMs: number;
  cursorAgentId: string;
  usage: null;
}> {
  const started = Date.now();
  if (!input.cursorAgentId) {
    const response = await providerFetch(joinUrl(input.baseUrl, '/v1/agents'), {
      method: 'POST',
      headers: headers(input.apiToken),
      body: JSON.stringify({
        prompt: { text: input.prompt },
        mode: 'plan',
      }),
    });
    if (response.status === 401 || response.status === 403) {
      throw new ProviderError(response.status, 'Cursor отклонил API-токен');
    }
    if (!response.ok) {
      throw new ProviderError(response.status, 'Cursor не смог начать диалог');
    }
    const parsed = CreateAgentResponse.safeParse(await readJson(response));
    if (!parsed.success) throw new ProviderError(502, 'Cursor вернул неожиданный ответ');
    const text = await waitForRun({
      baseUrl: input.baseUrl,
      apiToken: input.apiToken,
      agentId: parsed.data.agent.id,
      runId: parsed.data.run.id,
      timeoutMs: input.timeoutMs,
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
      body: JSON.stringify({
        prompt: { text: input.prompt },
        mode: 'plan',
      }),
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
    await sleep(2000);
    return chatCursor({ ...input, busyRetries: retries + 1 });
  }
  if (!response.ok) {
    throw new ProviderError(response.status, 'Cursor не смог продолжить диалог');
  }
  const parsed = CreateRunResponse.safeParse(await readJson(response));
  const runId = parsed.success ? (parsed.data.run?.id ?? parsed.data.id) : undefined;
  if (!runId) throw new ProviderError(502, 'Cursor вернул неожиданный ответ');
  const text = await waitForRun({
    baseUrl: input.baseUrl,
    apiToken: input.apiToken,
    agentId: input.cursorAgentId,
    runId,
    timeoutMs: input.timeoutMs,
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
