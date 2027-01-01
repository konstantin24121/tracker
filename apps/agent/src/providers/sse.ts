import { abortError } from './errors.js';

export interface SseEvent {
  event: string;
  data: string;
  id?: string;
}

export async function readSseStream(
  response: Response,
  onEvent: (event: SseEvent) => void | Promise<void>,
  signal?: AbortSignal,
): Promise<void> {
  const reader = response.body?.getReader();
  if (!reader) return;
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    while (true) {
      if (signal?.aborted) throw abortError();
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      buffer = await flushSseBuffer(buffer, onEvent);
    }
    buffer += decoder.decode();
    await flushSseBuffer(`${buffer}\n\n`, onEvent);
  } finally {
    reader.releaseLock();
  }
}

async function flushSseBuffer(
  buffer: string,
  onEvent: (event: SseEvent) => void | Promise<void>,
): Promise<string> {
  const parts = buffer.split(/\r?\n\r?\n/);
  const rest = parts.pop() ?? '';
  for (const part of parts) {
    const parsed = parseSseBlock(part);
    if (parsed) await onEvent(parsed);
  }
  return rest;
}

function parseSseBlock(block: string): SseEvent | null {
  let event = 'message';
  let id: string | undefined;
  const data: string[] = [];
  for (const rawLine of block.split(/\r?\n/)) {
    if (!rawLine || rawLine.startsWith(':')) continue;
    const line = rawLine.trimEnd();
    if (line.startsWith('event:')) event = line.slice(6).trim();
    else if (line.startsWith('id:')) id = line.slice(3).trim();
    else if (line.startsWith('data:')) data.push(line.slice(5).trimStart());
  }
  if (data.length === 0) return null;
  return { event, data: data.join('\n'), id };
}

export function appendStreamText(current: string, incoming: string): string {
  if (!incoming) return current;
  if (incoming.startsWith(current)) return incoming;
  return current + incoming;
}
