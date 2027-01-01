import { abortError, ProviderError } from './errors.js';

function requestSignal(timeoutMs: number, signal?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(timeoutMs);
  return signal ? AbortSignal.any([timeout, signal]) : timeout;
}

export async function providerFetch(
  url: string,
  init: RequestInit & { timeoutMs?: number } = {},
): Promise<Response> {
  const { timeoutMs = 30_000, signal, ...rest } = init;
  try {
    return await fetch(url, { ...rest, signal: requestSignal(timeoutMs, signal ?? undefined) });
  } catch (error) {
    if (signal?.aborted) {
      throw abortError();
    }
    if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
      throw new ProviderError(504, 'Провайдер не успел ответить');
    }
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

export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortError());
      return;
    }
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(abortError());
      },
      { once: true },
    );
  });
}
