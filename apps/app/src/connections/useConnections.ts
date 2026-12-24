import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ApiRoutes,
  ConnectionResponse,
  ConnectionsCatalogResponse,
  DisconnectConnectionResponse,
  JiraMyselfResponse,
  type ConnectionPermissionMode,
  type SourceKind,
} from '@tacker/shared';
import { apiRequest } from '../api/client';

export const connectionsQueryKey = ['connections'] as const;

export function useConnectionsCatalog() {
  return useQuery({
    queryKey: connectionsQueryKey,
    queryFn: () => apiRequest(ApiRoutes.connections.catalog, ConnectionsCatalogResponse),
  });
}

export function useConnectionKind(kind: SourceKind) {
  const catalog = useConnectionsCatalog();
  const item = catalog.data?.items.find((entry) => entry.kind === kind) ?? null;
  return { ...catalog, item };
}

export function useUpdateConnectionPermissions(connectionId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (permissions: Record<string, ConnectionPermissionMode>) => {
      if (!connectionId) throw new Error('connectionId is required');
      return apiRequest(ApiRoutes.connections.permissions(connectionId), ConnectionResponse, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ permissions }),
      });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: connectionsQueryKey }),
  });
}

export function useDisconnectConnection(connectionId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => {
      if (!connectionId) throw new Error('connectionId is required');
      return apiRequest(ApiRoutes.connections.byId(connectionId), DisconnectConnectionResponse, {
        method: 'DELETE',
      });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: connectionsQueryKey }),
  });
}

export function useJiraMyself(connectionId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ['connections', connectionId, 'jira', 'myself'],
    enabled: Boolean(connectionId) && enabled,
    queryFn: () => apiRequest(ApiRoutes.connections.jiraMyself(connectionId!), JiraMyselfResponse),
  });
}
