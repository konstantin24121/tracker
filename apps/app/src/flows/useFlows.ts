import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ApiRoutes,
  FlowResponse,
  FlowsListResponse,
  type CreateFlowBody,
  type UpdateFlowBody,
} from '@tacker/shared';
import { apiRequest } from '../api/client';

export const flowsQueryKey = ['flows'] as const;
export const flowQueryKey = (id: string) => ['flows', id] as const;

export function useFlows() {
  return useQuery({
    queryKey: flowsQueryKey,
    queryFn: () => apiRequest(ApiRoutes.flows.list, FlowsListResponse),
  });
}

export function useFlow(id: string | undefined) {
  return useQuery({
    queryKey: flowQueryKey(id ?? ''),
    enabled: Boolean(id),
    queryFn: () => apiRequest(ApiRoutes.flows.byId(id!), FlowResponse),
  });
}

export function useCreateFlow() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateFlowBody) =>
      apiRequest(ApiRoutes.flows.create, FlowResponse, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      }),
    onSuccess: (data) => {
      queryClient.setQueryData(flowQueryKey(data.flow.id), data);
      void queryClient.invalidateQueries({ queryKey: flowsQueryKey });
    },
  });
}

export function useCreateAndOpenFlow() {
  const create = useCreateFlow();
  return {
    ...create,
    createAndOpen: (title: string, onOpened: (id: string) => void) => {
      if (create.isPending) return;
      create.mutate(
        { title },
        {
          onSuccess: (data) => onOpened(data.flow.id),
        },
      );
    },
  };
}

export function useUpdateFlow(id?: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateFlowBody & { id?: string }) => {
      const flowId = input.id ?? id;
      if (!flowId) throw new Error('flow id is required');
      return apiRequest(ApiRoutes.flows.byId(flowId), FlowResponse, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          title: input.title,
          settings: input.settings,
          instructions: input.instructions,
        }),
      });
    },
    onSuccess: (data) => {
      queryClient.setQueryData(flowQueryKey(data.flow.id), data);
      void queryClient.invalidateQueries({ queryKey: flowsQueryKey });
    },
  });
}
