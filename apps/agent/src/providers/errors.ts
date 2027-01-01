export class ProviderError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export class ChatAbortedError extends Error {
  constructor(readonly cursorAgentId: string | null = null) {
    super('aborted');
    this.name = 'AbortError';
  }
}

export function isInvalidCredentials(error: unknown): boolean {
  return error instanceof ProviderError && (error.status === 401 || error.status === 403);
}

export function isAbortError(error: unknown): boolean {
  return (
    error instanceof ChatAbortedError ||
    (error instanceof Error && error.name === 'AbortError')
  );
}

export function abortError(cursorAgentId: string | null = null): ChatAbortedError {
  return new ChatAbortedError(cursorAgentId);
}

export function throwIfAborted(signal?: AbortSignal, cursorAgentId: string | null = null): void {
  if (signal?.aborted) throw abortError(cursorAgentId);
}
