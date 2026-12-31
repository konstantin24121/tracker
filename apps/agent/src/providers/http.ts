import { ProviderError } from './errors.js';

export async function providerFetch(
  url: string,
  init: RequestInit & { timeoutMs?: number } = {},
): Promise<Response> {
  const { timeoutMs = 30_000, ...rest } = init;
  try {
    return await fetch(url, { ...rest, signal: AbortSignal.timeout(timeoutMs) });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'network error';
    throw new ProviderError(502, message);
  }
}

export async function readJson(response: Response): Promise<unknown> {
  return response.json().catch(() => null);
}

export function joinUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
}

export function normalizeHttpsBaseUrl(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'https:') {
    throw new Error('HTTPS required');
  }
  return url.toString().replace(/\/+$/, '');
}

export function normalizeOpenAiBaseUrl(value: string): string {
  const normalized = normalizeHttpsBaseUrl(value);
  return normalized.endsWith('/v1') ? normalized : `${normalized}/v1`;
}
