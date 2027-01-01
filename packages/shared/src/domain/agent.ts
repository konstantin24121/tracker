import { z } from 'zod';
import { FlowDraft } from './flow-data.js';
import { ConnectionStatus } from './source.js';

/** Внешний AI-провайдер, которого пользователь подключает своим токеном. */
export const AgentKind = z.enum(['claude', 'cursor', 'openai']);
export type AgentKind = z.infer<typeof AgentKind>;

/** Подключение пользователя к AI-агенту. Секреты в контракт не попадают никогда. */
export const AgentConnection = z.object({
  id: z.string(),
  ownerId: z.string(),
  kind: AgentKind,
  name: z.string(),
  baseUrl: z.url(),
  status: ConnectionStatus,
  accountLabel: z.string().nullable(),
  model: z.string().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type AgentConnection = z.infer<typeof AgentConnection>;

export const ConversationRole = z.enum(['user', 'assistant']);
export type ConversationRole = z.infer<typeof ConversationRole>;

export const ConversationMessage = z.object({
  id: z.string(),
  role: ConversationRole,
  content: z.string(),
  thinking: z.string().nullable(),
  thinkingDurationMs: z.number().int().nonnegative().nullable(),
  canceled: z.boolean().optional(),
  draft: FlowDraft.nullable().optional(),
  createdAt: z.iso.datetime(),
});
export type ConversationMessage = z.infer<typeof ConversationMessage>;

/** Лимиты и расход, если провайдер вернул их в ответе или заголовках. */
export const ConversationUsage = z.object({
  inputTokens: z.number().int().nonnegative().nullable(),
  outputTokens: z.number().int().nonnegative().nullable(),
  requestsLimit: z.number().int().nonnegative().nullable(),
  requestsRemaining: z.number().int().nonnegative().nullable(),
  tokensLimit: z.number().int().nonnegative().nullable(),
  tokensRemaining: z.number().int().nonnegative().nullable(),
});
export type ConversationUsage = z.infer<typeof ConversationUsage>;

/** Модель провайдера, которую можно выбрать в чате. */
export const AgentModel = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
});
export type AgentModel = z.infer<typeof AgentModel>;

/** Диалог пользователя с подключённым агентом внутри одного Flow. */
export const Conversation = z.object({
  id: z.string(),
  ownerId: z.string(),
  flowId: z.string(),
  connectionId: z.string(),
  kind: AgentKind,
  model: z.string().nullable(),
  title: z.string(),
  messageCount: z.number().int().nonnegative(),
  messages: z.array(ConversationMessage),
  usage: ConversationUsage.nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Conversation = z.infer<typeof Conversation>;

/** Карточка диалога в списке чатов Flow: без ленты сообщений. */
export const ConversationListItem = Conversation.omit({ messages: true });
export type ConversationListItem = z.infer<typeof ConversationListItem>;
