import type { TFunction } from 'i18next';

const THINKING_KEYS = [
  'flow.thinking',
  'flow.thinkingFlow',
  'flow.thinkingConversation',
  'flow.thinkingData',
  'flow.thinkingView',
  'flow.thinkingReply',
] as const;

export function thinkingPhrases(t: TFunction): string[] {
  return THINKING_KEYS.map((key) => t(key));
}
