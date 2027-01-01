import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AgentChatCancelResponse,
  AgentChatResponse,
  AgentChatStreamEvent,
  AgentConnectionResponse,
  AgentModelsResponse,
  AgentsCatalogResponse,
  ApiRoutes,
  ConversationResponse,
  ConversationsListResponse,
  DeleteConversationResponse,
  DisconnectAgentResponse,
  type AgentChatBody,
  type AgentChatStreamStatus,
  type AgentKind,
  type ConnectAgentTokenBody,
  type CreateConversationBody,
} from '@tacker/shared';
import { ApiError, apiEventStream, apiRequest } from '../api/client';
import { readFlowAgentWorkspace } from '../flows/readFlowAgentWorkspace.js';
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
  const [live, setLive] = useState<{
    thinking: string;
    text: string;
    status: AgentChatStreamStatus;
    label?: string;
  }>({ thinking: '', text: '', status: 'thinking' });
  const stopInflight = () => {
    abortRef.current?.abort();
    const requestId = requestIdRef.current;
    requestIdRef.current = null;
    cancelChatRequest(requestId);
  };
  const mutation = useMutation({
    mutationFn: async (body: AgentChatBody) => {
      stopInflight();
      const controller = new AbortController();
      abortRef.current = controller;
      const requestId = body.requestId ?? crypto.randomUUID();
      requestIdRef.current = requestId;
      setLive({ thinking: '', text: '', status: 'thinking' });
      const result: { done: AgentChatResponse | null } = { done: null };
      const workspace = body.workspace ?? (await readFlowAgentWorkspace());
      await apiEventStream(
        ApiRoutes.agent.chat,
        AgentChatStreamEvent,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ ...body, requestId, workspace }),
          signal: controller.signal,
        },
        (event) => {
          if (event.type === 'status') {
            setLive((current) => ({ ...current, status: event.status, label: event.label }));
          }
          if (event.type === 'thinking') {
            setLive((current) => ({ ...current, thinking: event.text, status: 'thinking' }));
          }
          if (event.type === 'text') {
            setLive((current) => ({ ...current, text: event.text, status: 'replying' }));
          }
          if (event.type === 'done') {
            result.done = { conversation: event.conversation, flow: event.flow };
          }
          if (event.type === 'error') {
            throw new ApiError(
              event.error.code === 'ABORTED' ? 499 : 502,
              event.error.code,
              event.error.message,
            );
          }
        },
      );
      if (!result.done) throw new ApiError(502, 'PROVIDER_ERROR', 'Агент временно недоступен');
      return result.done;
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
    live,
    abort: () => {
      stopInflight();
    },
  };
}
