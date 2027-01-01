function storageKey(connectionId: string): string {
  return `tacker.agent.model.${connectionId}`;
}

export function readStoredAgentModel(connectionId: string): string | null {
  try {
    const value = localStorage.getItem(storageKey(connectionId));
    return value && value.trim() ? value : null;
  } catch {
    return null;
  }
}

export function writeStoredAgentModel(connectionId: string, model: string): void {
  localStorage.setItem(storageKey(connectionId), model);
}
