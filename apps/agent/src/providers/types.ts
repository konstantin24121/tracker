import type { ConversationRole, ConversationUsage } from '@tacker/shared';

/** Ход диалога для провайдера: текст плюс thinking, который нужно вернуть модели. */
export interface ChatTurn {
  role: ConversationRole;
  content: string;
  thinking: string | null;
  thinkingSignature: string | null;
}

export interface ChatCompletion {
  text: string;
  thinking: string | null;
  thinkingSignature: string | null;
  thinkingDurationMs: number | null;
  cursorAgentId: string | null;
  usage: ConversationUsage | null;
}
