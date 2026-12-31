import type { AgentKind } from '@tacker/shared';

export const AgentDefaultBaseUrl: Record<AgentKind, string> = {
  claude: 'https://api.anthropic.com',
  cursor: 'https://api.cursor.com',
  openai: 'https://api.openai.com/v1',
};

export const AgentKinds: AgentKind[] = ['claude', 'cursor', 'openai'];
