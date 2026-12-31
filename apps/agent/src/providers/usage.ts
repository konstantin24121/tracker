import type { ConversationUsage } from '@tacker/shared';

function readNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) return Math.round(value);
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed) && parsed >= 0) return Math.round(parsed);
  }
  return null;
}

function headerNumber(headers: Headers, names: string[]): number | null {
  for (const name of names) {
    const value = readNumber(headers.get(name));
    if (value !== null) return value;
  }
  return null;
}

export function emptyUsage(): ConversationUsage {
  return {
    inputTokens: null,
    outputTokens: null,
    requestsLimit: null,
    requestsRemaining: null,
    tokensLimit: null,
    tokensRemaining: null,
  };
}

export function hasUsage(usage: ConversationUsage | null | undefined): usage is ConversationUsage {
  if (!usage) return false;
  return Object.values(usage).some((value) => value !== null);
}

export function readProviderUsage(headers: Headers, body: unknown): ConversationUsage | null {
  const usage = emptyUsage();
  const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : null;
  const rawUsage =
    record && record.usage && typeof record.usage === 'object'
      ? (record.usage as Record<string, unknown>)
      : null;

  usage.inputTokens = readNumber(rawUsage?.input_tokens ?? rawUsage?.prompt_tokens);
  usage.outputTokens = readNumber(rawUsage?.output_tokens ?? rawUsage?.completion_tokens);
  usage.requestsLimit = headerNumber(headers, [
    'anthropic-ratelimit-requests-limit',
    'x-ratelimit-limit-requests',
  ]);
  usage.requestsRemaining = headerNumber(headers, [
    'anthropic-ratelimit-requests-remaining',
    'x-ratelimit-remaining-requests',
  ]);
  usage.tokensLimit = headerNumber(headers, [
    'anthropic-ratelimit-tokens-limit',
    'anthropic-ratelimit-input-tokens-limit',
    'x-ratelimit-limit-tokens',
  ]);
  usage.tokensRemaining = headerNumber(headers, [
    'anthropic-ratelimit-tokens-remaining',
    'anthropic-ratelimit-input-tokens-remaining',
    'x-ratelimit-remaining-tokens',
  ]);

  return hasUsage(usage) ? usage : null;
}
