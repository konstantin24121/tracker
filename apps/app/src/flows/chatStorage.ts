import type { ConversationMessage } from '@tacker/shared';

export interface LocalFlowChatDraft {
  messages: ConversationMessage[];
  failedText: string | null;
  error: string | null;
  connectionId: string | null;
}

export interface LocalFlowChats {
  activeId: string | null;
  drafts: Record<string, LocalFlowChatDraft>;
}

function storageKey(flowId: string): string {
  return `tacker.flow.chats.${flowId}`;
}

function emptyDraft(): LocalFlowChatDraft {
  return { messages: [], failedText: null, error: null, connectionId: null };
}

export function readLocalFlowChats(flowId: string): LocalFlowChats {
  try {
    const raw = localStorage.getItem(storageKey(flowId));
    if (!raw) return { activeId: null, drafts: {} };
    const parsed = JSON.parse(raw) as LocalFlowChats;
    if (!parsed || typeof parsed !== 'object' || !parsed.drafts) {
      return { activeId: null, drafts: {} };
    }
    return {
      activeId: parsed.activeId ?? null,
      drafts: parsed.drafts,
    };
  } catch {
    return { activeId: null, drafts: {} };
  }
}

export function writeLocalFlowChats(flowId: string, value: LocalFlowChats): void {
  localStorage.setItem(storageKey(flowId), JSON.stringify(value));
}

export function readLocalFlowChatDraft(
  flowId: string,
  conversationId: string | null,
): LocalFlowChatDraft {
  if (!conversationId) return emptyDraft();
  return readLocalFlowChats(flowId).drafts[conversationId] ?? emptyDraft();
}

export function writeLocalFlowChatDraft(
  flowId: string,
  conversationId: string,
  draft: LocalFlowChatDraft,
  activeId: string | null,
): void {
  const current = readLocalFlowChats(flowId);
  writeLocalFlowChats(flowId, {
    activeId,
    drafts: { ...current.drafts, [conversationId]: draft },
  });
}

export function clearLocalFlowChatDraft(flowId: string, conversationId: string): void {
  const current = readLocalFlowChats(flowId);
  const drafts = { ...current.drafts };
  delete drafts[conversationId];
  writeLocalFlowChats(flowId, {
    activeId: current.activeId === conversationId ? null : current.activeId,
    drafts,
  });
}
