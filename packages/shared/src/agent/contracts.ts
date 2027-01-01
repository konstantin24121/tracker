import { z } from 'zod';
import {
  AgentConnection,
  AgentKind,
  AgentModel,
  Conversation,
  ConversationListItem,
} from '../domain/agent.js';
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

export const AgentModelsResponse = z.object({
  items: z.array(AgentModel),
});
export type AgentModelsResponse = z.infer<typeof AgentModelsResponse>;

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
  model: z.string().min(1).optional(),
  requestId: z.string().uuid().optional(),
});
export type AgentChatBody = z.infer<typeof AgentChatBody>;

export const AgentChatCancelBody = z.object({
  requestId: z.string().uuid(),
});
export type AgentChatCancelBody = z.infer<typeof AgentChatCancelBody>;

export const AgentChatCancelResponse = z.object({
  ok: z.literal(true),
});
export type AgentChatCancelResponse = z.infer<typeof AgentChatCancelResponse>;

export const AgentChatResponse = z.object({
  conversation: Conversation,
  flow: Flow,
});
export type AgentChatResponse = z.infer<typeof AgentChatResponse>;

export const AgentTranscribeMimeType = z.enum([
  'audio/wav',
  'audio/webm',
  'audio/ogg',
  'audio/mpeg',
  'audio/mp4',
]);
export type AgentTranscribeMimeType = z.infer<typeof AgentTranscribeMimeType>;

export const AgentTranscribeBody = z.object({
  connectionId: z.string().min(1),
  model: z.string().min(1),
  mimeType: AgentTranscribeMimeType,
  audioBase64: z.string().min(1).max(1_400_000),
});
export type AgentTranscribeBody = z.infer<typeof AgentTranscribeBody>;

export const AgentTranscribeResponse = z.object({
  text: z.string(),
});
export type AgentTranscribeResponse = z.infer<typeof AgentTranscribeResponse>;
