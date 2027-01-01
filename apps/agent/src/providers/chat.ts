import type { AgentKind, Flow, FlowAgentWorkspace } from '@tacker/shared';
import type { AgentConfig } from '../config.js';
import { buildFlowAgentInstructions } from '../instructions.js';
import type { AgentConnectionDoc } from '../connections/repository.js';
import { chatClaude, listClaudeModels, verifyClaudeToken } from './claude.js';
import { buildCursorPrompt, chatCursor, listCursorModels, verifyCursorToken } from './cursor.js';
import { chatOpenAi, listOpenAiModels, verifyOpenAiToken } from './openai.js';
import type { ChatCompletion, ChatStreamHandlers, ChatTurn } from './types.js';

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

export async function listAgentModels(
  kind: AgentKind,
  baseUrl: string,
  apiToken: string,
): Promise<Array<{ id: string; label: string }>> {
  if (kind === 'claude') return listClaudeModels(baseUrl, apiToken);
  if (kind === 'cursor') return listCursorModels(baseUrl, apiToken);
  return listOpenAiModels(baseUrl, apiToken);
}

export async function completeChat(input: {
  config: AgentConfig;
  connection: AgentConnectionDoc;
  apiToken: string;
  flow: Flow;
  workspace?: FlowAgentWorkspace;
  history: ChatTurn[];
  latestUserMessage: string;
  cursorAgentId: string | null;
  model?: string | null;
  signal?: AbortSignal;
  system?: string;
  stream?: ChatStreamHandlers;
}): Promise<ChatCompletion> {
  const system = input.system ?? buildFlowAgentInstructions(input.flow, input.workspace);
  const model =
    input.model ?? input.connection.model ?? defaultModel(input.connection.kind, input.config);
  if (input.connection.kind === 'claude') {
    const result = await chatClaude({
      baseUrl: input.connection.baseUrl,
      apiToken: input.apiToken,
      model: model ?? input.config.AGENT_CLAUDE_MODEL,
      system,
      messages: input.history,
      signal: input.signal,
      stream: input.stream,
    });
    return { ...result, cursorAgentId: null };
  }
  if (input.connection.kind === 'openai') {
    const result = await chatOpenAi({
      baseUrl: input.connection.baseUrl,
      apiToken: input.apiToken,
      model: model ?? input.config.AGENT_OPENAI_MODEL,
      system,
      messages: input.history,
      signal: input.signal,
      stream: input.stream,
    });
    return { ...result, cursorAgentId: null };
  }

  const isFollowUp = Boolean(input.cursorAgentId);
  const prior = isFollowUp ? [] : input.history.slice(0, -1);
  const result = await chatCursor({
    baseUrl: input.connection.baseUrl,
    apiToken: input.apiToken,
    cursorAgentId: input.cursorAgentId,
    timeoutMs: input.config.AGENT_CURSOR_TIMEOUT_MS,
    prompt: buildCursorPrompt({
      system,
      history: prior,
      latestUserMessage: input.latestUserMessage,
      isFollowUp,
    }),
    model,
    signal: input.signal,
    stream: input.stream,
  });
  return result;
}
