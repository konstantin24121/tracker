import { z } from 'zod';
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
  createdAt: z.iso.datetime(),
});
export type ConversationMessage = z.infer<typeof ConversationMessage>;

/** Диалог пользователя с подключённым агентом. */
export const Conversation = z.object({
  id: z.string(),
  ownerId: z.string(),
  connectionId: z.string(),
  kind: AgentKind,
  messages: z.array(ConversationMessage),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Conversation = z.infer<typeof Conversation>;
