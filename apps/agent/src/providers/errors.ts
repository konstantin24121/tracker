export class ProviderError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export function isInvalidCredentials(error: unknown): boolean {
  return error instanceof ProviderError && (error.status === 401 || error.status === 403);
}
