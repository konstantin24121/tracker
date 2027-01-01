import type { AgentCatalogItem } from '@tacker/shared';

function canTranscribeAudio(items: AgentCatalogItem[]): boolean {
  return items.some(
    (item) =>
      item.connection?.status === 'active' && (item.kind === 'openai' || item.kind === 'claude'),
  );
}

export function dictationTarget(
  items: AgentCatalogItem[],
  activeConnectionId: string | null,
  model: string | null,
): { connectionId: string; model: string } | null {
  if (!canTranscribeAudio(items)) return null;
  const active = items.find(
    (item) => item.connection?.id === activeConnectionId && item.connection.status === 'active',
  );
  const connection = active?.connection;
  if (!connection) return null;
  return { connectionId: connection.id, model: model ?? connection.model ?? 'default' };
}
