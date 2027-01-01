import { useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AgentChatCancelResponse,
  AgentChatResponse,
  AgentConnectionResponse,
  AgentModelsResponse,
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
import { ApiError, apiRequest } from '../api/client';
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

export const agentModelsQueryKey = (connectionId: string) =>
  ['agent', 'models', connectionId] as const;

export function useAgentModels(connectionId: string | undefined) {
  return useQuery({
    queryKey: agentModelsQueryKey(connectionId ?? ''),
    enabled: Boolean(connectionId),
    queryFn: () => apiRequest(ApiRoutes.agent.models(connectionId!), AgentModelsResponse),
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
      const { messages: _messages, ...item } = data.conversation;
      queryClient.setQueryData(
        conversationsQueryKey(flowId),
        (current: ConversationsListResponse | undefined) => {
          if (!current) return { items: [item] };
          if (current.items.some((entry) => entry.id === item.id)) return current;
          return { items: [...current.items, item] };
        },
      );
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
      queryClient.setQueryData(
        conversationsQueryKey(flowId),
        (current: ConversationsListResponse | undefined) => {
          if (!current) return current;
          return { items: current.items.filter((item) => item.id !== conversationId) };
        },
      );
      void queryClient.invalidateQueries({ queryKey: conversationsQueryKey(flowId) });
    },
  });
}

export function isChatAbortError(error: unknown): boolean {
  return (
    (error instanceof Error && error.name === 'AbortError') ||
    (error instanceof ApiError && error.code === 'ABORTED')
  );
}

function cancelChatRequest(requestId: string | null): void {
  if (!requestId) return;
  void apiRequest(ApiRoutes.agent.cancelChat, AgentChatCancelResponse, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ requestId }),
  }).catch(() => undefined);
}

export function useAgentChat(flowId: string | undefined) {
  const queryClient = useQueryClient();
  const abortRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef<string | null>(null);
  const stopInflight = () => {
    abortRef.current?.abort();
    const requestId = requestIdRef.current;
    requestIdRef.current = null;
    cancelChatRequest(requestId);
  };
  const mutation = useMutation({
    mutationFn: (body: AgentChatBody) => {
      stopInflight();
      const controller = new AbortController();
      abortRef.current = controller;
      const requestId = body.requestId ?? crypto.randomUUID();
      requestIdRef.current = requestId;
      return apiRequest(ApiRoutes.agent.chat, AgentChatResponse, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...body, requestId }),
        signal: controller.signal,
      });
    },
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
  return {
    ...mutation,
    abort: () => {
      stopInflight();
    },
  };
}
