import type { AgentKind, ConversationMessage } from '@tacker/shared';
import type { AgentConfig } from '../config.js';
import { FlowAgentInstructions } from '../instructions.js';
import type { AgentConnectionDoc } from '../connections/repository.js';
import { chatClaude, verifyClaudeToken } from './claude.js';
import { buildCursorPrompt, chatCursor, verifyCursorToken } from './cursor.js';
import { chatOpenAi, verifyOpenAiToken } from './openai.js';

export async function verifyAgentToken(
  kind: AgentKind,
  baseUrl: string,
  apiToken: string,
): Promise<string | null> {
  if (kind === 'claude') return verifyClaudeToken(baseUrl, apiToken);
  if (kind === 'cursor') return verifyCursorToken(baseUrl, apiToken);
  return verifyOpenAiToken(baseUrl, apiToken);
}

export function defaultModel(kind: AgentKind, config: AgentConfig): string | null {
  if (kind === 'claude') return config.AGENT_CLAUDE_MODEL;
  if (kind === 'openai') return config.AGENT_OPENAI_MODEL;
  return null;
}

export async function completeChat(input: {
  config: AgentConfig;
  connection: AgentConnectionDoc;
  apiToken: string;
  history: ConversationMessage[];
  latestUserMessage: string;
  cursorAgentId: string | null;
}): Promise<{ text: string; cursorAgentId: string | null }> {
  const model = input.connection.model ?? defaultModel(input.connection.kind, input.config);
  if (input.connection.kind === 'claude') {
    const text = await chatClaude({
      baseUrl: input.connection.baseUrl,
      apiToken: input.apiToken,
      model: model ?? input.config.AGENT_CLAUDE_MODEL,
      system: FlowAgentInstructions,
      messages: input.history,
    });
    return { text, cursorAgentId: null };
  }
  if (input.connection.kind === 'openai') {
    const text = await chatOpenAi({
      baseUrl: input.connection.baseUrl,
      apiToken: input.apiToken,
      model: model ?? input.config.AGENT_OPENAI_MODEL,
      system: FlowAgentInstructions,
      messages: input.history,
    });
    return { text, cursorAgentId: null };
  }

  const isFollowUp = Boolean(input.cursorAgentId);
  const prior = isFollowUp ? [] : input.history.slice(0, -1);
  const result = await chatCursor({
    baseUrl: input.connection.baseUrl,
    apiToken: input.apiToken,
    cursorAgentId: input.cursorAgentId,
    timeoutMs: input.config.AGENT_CURSOR_TIMEOUT_MS,
    prompt: buildCursorPrompt({
      system: FlowAgentInstructions,
      history: prior,
      latestUserMessage: input.latestUserMessage,
      isFollowUp,
    }),
  });
  return result;
}
