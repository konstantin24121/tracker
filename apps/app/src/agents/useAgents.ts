import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AgentChatResponse,
  AgentConnectionResponse,
  AgentsCatalogResponse,
  ApiRoutes,
  CurrentConversationResponse,
  DisconnectAgentResponse,
  ResetConversationResponse,
  type AgentChatBody,
  type AgentKind,
  type ConnectAgentTokenBody,
} from '@tacker/shared';
import { apiRequest } from '../api/client';

export const agentsQueryKey = ['agents'] as const;
export const conversationQueryKey = ['agent', 'conversation'] as const;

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
      queryClient.invalidateQueries({ queryKey: conversationQueryKey });
    },
  });
}

export function useCurrentConversation() {
  return useQuery({
    queryKey: conversationQueryKey,
    queryFn: () => apiRequest(ApiRoutes.agent.currentConversation, CurrentConversationResponse),
  });
}

export function useAgentChat() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: AgentChatBody) =>
      apiRequest(ApiRoutes.agent.chat, AgentChatResponse, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      }),
    onSuccess: (data) => {
      queryClient.setQueryData(conversationQueryKey, { conversation: data.conversation });
    },
  });
}

export function useResetConversation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      apiRequest(ApiRoutes.agent.resetConversation, ResetConversationResponse, {
        method: 'DELETE',
      }),
    onSuccess: () => queryClient.setQueryData(conversationQueryKey, { conversation: null }),
  });
}
