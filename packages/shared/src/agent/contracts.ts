import { z } from 'zod';
import {
  AgentConnection,
  AgentKind,
  AgentModel,
  Conversation,
  ConversationListItem,
} from '../domain/agent.js';
import { Flow } from '../domain/flow.js';
import { FlowDraft, FlowSourceRecordKind } from '../domain/flow-data.js';
import { SourceKind } from '../domain/source.js';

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

/** Тип записи источника: подключён ли он и есть ли у него локальная схема снимка. */
export const FlowAgentWorkspaceRecord = z.object({
  kind: FlowSourceRecordKind,
  synced: z.boolean(),
});
export type FlowAgentWorkspaceRecord = z.infer<typeof FlowAgentWorkspaceRecord>;

/** Подключение источника. В чат уходит схема записей, не сами синхронизированные данные. */
export const FlowAgentWorkspaceSource = z.object({
  source: SourceKind,
  connected: z.boolean(),
  records: z.array(FlowAgentWorkspaceRecord).max(16),
});
export type FlowAgentWorkspaceSource = z.infer<typeof FlowAgentWorkspaceSource>;

/** Инвентарь рабочего места: подключённые сервисы и схема синхронизированных записей. */
export const FlowAgentWorkspace = z.object({
  sources: z.array(FlowAgentWorkspaceSource).max(16),
});
export type FlowAgentWorkspace = z.infer<typeof FlowAgentWorkspace>;

export const AgentChatBody = z.object({
  content: z.string().trim().min(1).max(16_000),
  flowId: z.string().min(1),
  connectionId: z.string().min(1).optional(),
  conversationId: z.string().min(1).optional(),
  model: z.string().min(1).optional(),
  requestId: z.string().uuid().optional(),
  draft: FlowDraft.optional(),
  workspace: FlowAgentWorkspace.optional(),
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

export const AgentChatStreamStatus = z.enum(['thinking', 'working', 'replying']);
export type AgentChatStreamStatus = z.infer<typeof AgentChatStreamStatus>;

export const AgentChatStreamEvent = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('status'),
    status: AgentChatStreamStatus,
    label: z.string().optional(),
  }),
  z.object({
    type: z.literal('thinking'),
    text: z.string(),
  }),
  z.object({
    type: z.literal('text'),
    text: z.string(),
  }),
  z.object({
    type: z.literal('done'),
    conversation: Conversation,
    flow: Flow,
  }),
  z.object({
    type: z.literal('error'),
    error: z.object({
      code: z.string(),
      message: z.string(),
    }),
  }),
]);
export type AgentChatStreamEvent = z.infer<typeof AgentChatStreamEvent>;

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
