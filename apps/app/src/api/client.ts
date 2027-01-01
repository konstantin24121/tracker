import type { z } from 'zod';
import { ApiErrorResponse, ApiRoutes } from '@tacker/shared';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

let refreshInFlight: Promise<boolean> | null = null;

/** Одновременные 401 должны вызвать только один refresh. */
function refreshSession(): Promise<boolean> {
  refreshInFlight ??= fetch(ApiRoutes.auth.refresh, { method: 'POST', credentials: 'include' })
    .then((response) => response.ok)
    .catch(() => false)
    .finally(() => {
      refreshInFlight = null;
    });
  return refreshInFlight;
}

async function toApiError(response: Response): Promise<ApiError> {
  const parsed = ApiErrorResponse.safeParse(await response.json().catch(() => null));
  return parsed.success
    ? new ApiError(response.status, parsed.data.error.code, parsed.data.error.message)
    : new ApiError(response.status, 'INTERNAL', response.statusText);
}

export async function apiRequest<T extends z.ZodType>(
  path: string,
  schema: T,
  init: RequestInit = {},
): Promise<z.infer<T>> {
  const send = () => fetch(path, { ...init, credentials: 'include' });

  let response = await send();
  if (response.status === 401) {
    const error = await toApiError(response);
    if (error.code === 'UNAUTHENTICATED' && (await refreshSession())) {
      response = await send();
    } else {
      throw error;
    }
  }
  if (!response.ok) throw await toApiError(response);
  return schema.parse(await response.json());
}

export async function apiEventStream<T extends z.ZodType>(
  path: string,
  schema: T,
  init: RequestInit,
  onEvent: (event: z.infer<T>) => void,
): Promise<void> {
  const send = () =>
    fetch(path, {
      ...init,
      credentials: 'include',
      headers: {
        ...(init.headers ?? {}),
        accept: 'text/event-stream',
      },
    });

  let response = await send();
  if (response.status === 401) {
    const error = await toApiError(response);
    if (error.code === 'UNAUTHENTICATED' && (await refreshSession())) {
      response = await send();
    } else {
      throw error;
    }
  }
  if (!response.ok) throw await toApiError(response);
  const reader = response.body?.getReader();
  if (!reader) throw new ApiError(502, 'INTERNAL', 'Пустой поток ответа');
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      buffer = emitSseEvents(buffer, schema, onEvent);
    }
    buffer += decoder.decode();
    emitSseEvents(`${buffer}\n\n`, schema, onEvent);
  } finally {
    reader.releaseLock();
  }
}

function emitSseEvents<T extends z.ZodType>(
  buffer: string,
  schema: T,
  onEvent: (event: z.infer<T>) => void,
): string {
  const parts = buffer.split(/\r?\n\r?\n/);
  const rest = parts.pop() ?? '';
  for (const part of parts) {
    const data = part
      .split(/\r?\n/)
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trimStart())
      .join('\n');
    if (!data) continue;
    onEvent(schema.parse(JSON.parse(data)));
  }
  return rest;
}

export async function logout(): Promise<void> {
  await fetch(ApiRoutes.auth.logout, { method: 'POST', credentials: 'include' });
}
