const CANCEL_TTL_MS = 120_000;

const inflight = new Map<string, AbortController>();
const cancelled = new Map<string, number>();

function pruneCancelled(now = Date.now()): void {
  for (const [requestId, at] of cancelled) {
    if (now - at > CANCEL_TTL_MS) cancelled.delete(requestId);
  }
}

export function beginChatRequest(requestId: string | undefined, abort: AbortController): boolean {
  if (!requestId) return false;
  pruneCancelled();
  if (cancelled.delete(requestId)) {
    abort.abort();
    return true;
  }
  inflight.set(requestId, abort);
  return false;
}

export function endChatRequest(requestId: string | undefined): void {
  if (requestId) inflight.delete(requestId);
}

export function cancelChatRequest(requestId: string): void {
  pruneCancelled();
  cancelled.set(requestId, Date.now());
  inflight.get(requestId)?.abort();
}
