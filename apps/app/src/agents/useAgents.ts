import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AgentChatResponse,
  AgentConnectionResponse,
  AgentsCatalogResponse,
  ApiRoutes,
  ConversationResponse,
  ConversationsListResponse,
  DeleteConversationResponse,
  DisconnectAgentResponse,
  type AgentChatBody,
  type AgentKind,
  type ConnectAgentTokenBody,
  type CreateConversationBody,
} from '@tacker/shared';
import { apiRequest } from '../api/client';
import { flowQueryKey } from '../flows/useFlows';

export const agentsQueryKey = ['agents'] as const;
export const conversationsQueryKey = (flowId: string) =>
  ['agent', 'conversations', flowId] as const;
export const conversationQueryKey = (conversationId: string) =>
  ['agent', 'conversation', conversationId] as const;

export function useAgentsCatalog() {
  return useQuery({
    queryKey: agentsQueryKey,
    queryFn: () => apiRequest(ApiRoutes.agent.catalog, AgentsCatalogResponse),
  });
}

export function useAgentKind(kind: AgentKind) {
  const catalog = useAgentsCatalog();
  const item = catalog.data?.items.find((entry) => entry.kind === kind) ?? null;
  return { ...catalog, item };
}

export function useConnectAgentToken(kind: AgentKind) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: ConnectAgentTokenBody) =>
      apiRequest(ApiRoutes.agent.token(kind), AgentConnectionResponse, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: agentsQueryKey }),
  });
}

export function useDisconnectAgent(connectionId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => {
      if (!connectionId) throw new Error('connectionId is required');
      return apiRequest(ApiRoutes.agent.byId(connectionId), DisconnectAgentResponse, {
        method: 'DELETE',
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: agentsQueryKey });
      queryClient.invalidateQueries({ queryKey: ['agent'] });
    },
  });
}

export function useConversations(flowId: string | undefined) {
  return useQuery({
    queryKey: conversationsQueryKey(flowId ?? ''),
    enabled: Boolean(flowId),
    queryFn: () => apiRequest(ApiRoutes.agent.conversations(flowId!), ConversationsListResponse),
  });
}

export function useConversation(conversationId: string | undefined) {
  return useQuery({
    queryKey: conversationQueryKey(conversationId ?? ''),
    enabled: Boolean(conversationId),
    queryFn: () => apiRequest(ApiRoutes.agent.conversation(conversationId!), ConversationResponse),
  });
}

export function useCreateConversation(flowId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateConversationBody) =>
      apiRequest(ApiRoutes.agent.createConversation, ConversationResponse, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      }),
    onSuccess: (data) => {
      if (!flowId) return;
      queryClient.setQueryData(conversationQueryKey(data.conversation.id), data);
      void queryClient.invalidateQueries({ queryKey: conversationsQueryKey(flowId) });
    },
  });
}

export function useDeleteConversation(flowId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (conversationId: string) =>
      apiRequest(ApiRoutes.agent.conversation(conversationId), DeleteConversationResponse, {
        method: 'DELETE',
      }),
    onSuccess: (_data, conversationId) => {
      queryClient.removeQueries({ queryKey: conversationQueryKey(conversationId) });
      if (!flowId) return;
      void queryClient.invalidateQueries({ queryKey: conversationsQueryKey(flowId) });
    },
  });
}

export function useAgentChat(flowId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: AgentChatBody) =>
      apiRequest(ApiRoutes.agent.chat, AgentChatResponse, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      }),
    onSuccess: (data) => {
      queryClient.setQueryData(conversationQueryKey(data.conversation.id), {
        conversation: data.conversation,
      });
      if (flowId) {
        queryClient.setQueryData(flowQueryKey(flowId), { flow: data.flow });
        void queryClient.invalidateQueries({ queryKey: conversationsQueryKey(flowId) });
        void queryClient.invalidateQueries({ queryKey: ['flows'] });
      }
    },
  });
}
