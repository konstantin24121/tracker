import { FlowDraft, isFlowDraftEmpty, type FlowDraft as FlowDraftValue } from '@tacker/shared';

function storageKey(flowId: string): string {
  return `tacker.flow.draft.${flowId}`;
}

function dismissedKey(flowId: string): string {
  return `tacker.flow.draft.dismissed.${flowId}`;
}

export function readLocalFlowDraft(flowId: string): FlowDraftValue | null {
  try {
    const raw = localStorage.getItem(storageKey(flowId));
    if (!raw) return null;
    const parsed = FlowDraft.safeParse(JSON.parse(raw));
    if (!parsed.success || isFlowDraftEmpty(parsed.data)) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

export function writeLocalFlowDraft(flowId: string, draft: FlowDraftValue): void {
  if (isFlowDraftEmpty(draft)) {
    clearLocalFlowDraft(flowId);
    return;
  }
  localStorage.setItem(storageKey(flowId), JSON.stringify(draft));
}

export function clearLocalFlowDraft(flowId: string): void {
  localStorage.removeItem(storageKey(flowId));
}

export function readDismissedFlowDraftId(flowId: string): string | null {
  return localStorage.getItem(dismissedKey(flowId));
}

export function writeDismissedFlowDraftId(flowId: string, messageId: string): void {
  localStorage.setItem(dismissedKey(flowId), messageId);
}

export function clearDismissedFlowDraftId(flowId: string): void {
  localStorage.removeItem(dismissedKey(flowId));
}
