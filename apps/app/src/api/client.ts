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

export async function logout(): Promise<void> {
  await fetch(ApiRoutes.auth.logout, { method: 'POST', credentials: 'include' });
}
