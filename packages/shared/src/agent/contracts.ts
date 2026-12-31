import { z } from 'zod';
import { AgentConnection, AgentKind, Conversation, ConversationListItem } from '../domain/agent.js';
import { Flow } from '../domain/flow.js';

export const AgentCatalogItem = z.object({
  kind: AgentKind,
  tokenAuthSupported: z.boolean(),
  defaultBaseUrl: z.url(),
  customBaseUrlSupported: z.boolean(),
  connection: AgentConnection.nullable(),
});
export type AgentCatalogItem = z.infer<typeof AgentCatalogItem>;

export const AgentsCatalogResponse = z.object({
  items: z.array(AgentCatalogItem),
});
export type AgentsCatalogResponse = z.infer<typeof AgentsCatalogResponse>;

export const AgentConnectionResponse = z.object({
  connection: AgentConnection,
});
export type AgentConnectionResponse = z.infer<typeof AgentConnectionResponse>;

export const DisconnectAgentResponse = z.object({
  ok: z.literal(true),
});
export type DisconnectAgentResponse = z.infer<typeof DisconnectAgentResponse>;

export const ConnectAgentTokenBody = z.object({
  apiToken: z.string().min(1),
  baseUrl: z.url().optional(),
  model: z.string().min(1).optional(),
});
export type ConnectAgentTokenBody = z.infer<typeof ConnectAgentTokenBody>;

export const ConversationsListResponse = z.object({
  items: z.array(ConversationListItem),
});
export type ConversationsListResponse = z.infer<typeof ConversationsListResponse>;

export const ConversationResponse = z.object({
  conversation: Conversation,
});
export type ConversationResponse = z.infer<typeof ConversationResponse>;

export const CreateConversationBody = z.object({
  flowId: z.string().min(1),
  connectionId: z.string().min(1),
});
export type CreateConversationBody = z.infer<typeof CreateConversationBody>;

export const DeleteConversationResponse = z.object({
  ok: z.literal(true),
});
export type DeleteConversationResponse = z.infer<typeof DeleteConversationResponse>;

export const AgentChatBody = z.object({
  content: z.string().trim().min(1).max(16_000),
  flowId: z.string().min(1),
  connectionId: z.string().min(1).optional(),
  conversationId: z.string().min(1).optional(),
});
export type AgentChatBody = z.infer<typeof AgentChatBody>;

export const AgentChatResponse = z.object({
  conversation: Conversation,
  flow: Flow,
});
export type AgentChatResponse = z.infer<typeof AgentChatResponse>;
