import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ApiRoutes,
  ConnectionResponse,
  ConnectionsCatalogResponse,
  DisconnectConnectionResponse,
  GitLabMyselfResponse,
  GitLabProjectsResponse,
  JiraMyselfResponse,
  JiraProjectsResponse,
  UserMatches,
  isServiceAccount,
  type ConnectionPermissionMode,
  type ConnectGitLabTokenBody,
  type ConnectJiraTokenBody,
  type SourceKind,
} from '@tacker/shared';
import { apiRequest } from '../api/client';
import { indexPeopleByIdentity, matchPeople } from '../people/matchPeople.js';
import {
  clearStoredConnectionData,
  gitlabUserToSourceUser,
  jiraUserToSourceUser,
  readGitLabSyncMeta,
  readJiraSyncMeta,
  readStoredGitLabBranches,
  readStoredGitLabMergeRequests,
  readStoredGitLabPipelines,
  readStoredGitLabProjects,
  deleteJunkSourceUsers,
  readStoredJiraIssues,
  readStoredSourceUsers,
} from '../storage/localDb';
import { syncGitLab, type GitLabSyncProgress } from './syncGitLab.js';
import { syncJiraIssues, type JiraSyncProgress } from './syncJiraIssues.js';
import { syncPeopleDirectory } from '../people/syncPeopleDirectory.js';

export const connectionsQueryKey = ['connections'] as const;
export const jiraIssuesQueryKey = (connectionId: string | undefined) =>
  ['local', 'jira-issues', connectionId] as const;
export const gitlabDataQueryKey = (connectionId: string | undefined) =>
  ['local', 'gitlab-data', connectionId] as const;
export const peopleQueryKey = ['local', 'people'] as const;
export const peopleDirectorySyncKey = ['local', 'people-directory'] as const;
export const sourceUsersQueryKey = (connectionId: string | undefined) =>
  ['local', 'source-users', connectionId] as const;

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
    mutationFn: async () => {
      if (!connectionId) throw new Error('connectionId is required');
      const result = await apiRequest(
        ApiRoutes.connections.byId(connectionId),
        DisconnectConnectionResponse,
        { method: 'DELETE' },
      );
      await clearStoredConnectionData(connectionId);
      return result;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: connectionsQueryKey });
      queryClient.invalidateQueries({ queryKey: ['local', 'jira-issues'] });
      queryClient.invalidateQueries({ queryKey: ['local', 'gitlab-data'] });
      queryClient.invalidateQueries({ queryKey: peopleQueryKey });
      queryClient.invalidateQueries({ queryKey: ['local', 'source-users'] });
    },
  });
}

export function useConnectJiraToken() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: ConnectJiraTokenBody) =>
      apiRequest(ApiRoutes.connections.jiraToken, ConnectionResponse, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: connectionsQueryKey }),
  });
}

export function useConnectGitLabToken() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: ConnectGitLabTokenBody) =>
      apiRequest(ApiRoutes.connections.gitlabToken, ConnectionResponse, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      }),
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

export function useJiraProjects(connectionId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ['connections', connectionId, 'jira', 'projects'],
    enabled: Boolean(connectionId) && enabled,
    queryFn: () =>
      apiRequest(ApiRoutes.connections.jiraProjects(connectionId!), JiraProjectsResponse),
  });
}

export function useGitLabMyself(connectionId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ['connections', connectionId, 'gitlab', 'myself'],
    enabled: Boolean(connectionId) && enabled,
    queryFn: () =>
      apiRequest(ApiRoutes.connections.gitlabMyself(connectionId!), GitLabMyselfResponse),
  });
}

export function useGitLabProjects(connectionId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ['connections', connectionId, 'gitlab', 'projects'],
    enabled: Boolean(connectionId) && enabled,
    queryFn: () =>
      apiRequest(ApiRoutes.connections.gitlabProjects(connectionId!), GitLabProjectsResponse),
  });
}

export function useStoredJiraIssues(connectionId: string | undefined) {
  return useQuery({
    queryKey: jiraIssuesQueryKey(connectionId),
    enabled: Boolean(connectionId),
    queryFn: async () => {
      const [issues, meta] = await Promise.all([
        readStoredJiraIssues(connectionId),
        connectionId ? readJiraSyncMeta(connectionId) : Promise.resolve(null),
      ]);
      return { issues, meta };
    },
  });
}

export function useStoredSourceUsers(connectionId: string | undefined) {
  return useQuery({
    queryKey: sourceUsersQueryKey(connectionId),
    enabled: Boolean(connectionId),
    queryFn: () => readStoredSourceUsers(connectionId),
  });
}

export function useStoredGitLabData(connectionId: string | undefined) {
  return useQuery({
    queryKey: gitlabDataQueryKey(connectionId),
    enabled: Boolean(connectionId),
    queryFn: async () => {
      const [projects, branches, mergeRequests, pipelines, meta] = await Promise.all([
        readStoredGitLabProjects(connectionId),
        readStoredGitLabBranches(connectionId),
        readStoredGitLabMergeRequests(connectionId),
        readStoredGitLabPipelines(connectionId),
        connectionId ? readGitLabSyncMeta(connectionId) : Promise.resolve(null),
      ]);
      return { projects, branches, mergeRequests, pipelines, meta };
    },
  });
}

export function usePeopleDirectory() {
  return useQuery({
    queryKey: peopleQueryKey,
    queryFn: async () => {
      await deleteJunkSourceUsers();
      const stored = await readStoredSourceUsers();
      const fallback = new Map<
        string,
        ReturnType<typeof jiraUserToSourceUser> | ReturnType<typeof gitlabUserToSourceUser>
      >();
      if (stored.length === 0) {
        for (const issue of await readStoredJiraIssues()) {
          for (const user of [issue.assignee, issue.reporter]) {
            if (!user || user.accountId.startsWith('legacy:')) continue;
            const sourceUser = jiraUserToSourceUser(issue.connectionId, user);
            if (isServiceAccount(sourceUser)) continue;
            fallback.set(`${sourceUser.connectionId}:${sourceUser.externalId}`, sourceUser);
          }
        }
        for (const mergeRequest of await readStoredGitLabMergeRequests()) {
          for (const user of [
            mergeRequest.author,
            ...mergeRequest.assignees,
            ...mergeRequest.reviewers,
          ]) {
            if (!user) continue;
            const sourceUser = gitlabUserToSourceUser(mergeRequest.connectionId, user);
            if (isServiceAccount(sourceUser)) continue;
            fallback.set(`${sourceUser.connectionId}:${sourceUser.externalId}`, sourceUser);
          }
        }
      }
      const users = stored.length > 0 ? stored : [...fallback.values()];
      let manual: UserMatches['matches'] = [];
      try {
        manual = (await apiRequest(ApiRoutes.auth.userMatches, UserMatches)).matches;
      } catch {
        manual = [];
      }
      const people = matchPeople(users, manual);
      return { people, byIdentity: indexPeopleByIdentity(people), manual, users };
    },
  });
}

export function useSyncJiraIssues(connectionId: string | undefined) {
  const queryClient = useQueryClient();
  const [progress, setProgress] = useState<JiraSyncProgress | null>(null);
  const mutation = useMutation({
    mutationFn: async (approved?: boolean) => {
      if (!connectionId) throw new Error('connectionId is required');
      return syncJiraIssues({
        connectionId,
        approved: Boolean(approved),
        onProgress: setProgress,
        onPageSaved: () => {
          void queryClient.invalidateQueries({ queryKey: jiraIssuesQueryKey(connectionId) });
          void queryClient.invalidateQueries({ queryKey: peopleQueryKey });
          void queryClient.invalidateQueries({ queryKey: sourceUsersQueryKey(connectionId) });
        },
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: jiraIssuesQueryKey(connectionId) });
      void queryClient.invalidateQueries({ queryKey: peopleQueryKey });
      void queryClient.invalidateQueries({ queryKey: sourceUsersQueryKey(connectionId) });
    },
  });
  return { ...mutation, progress };
}

export function useSyncPeopleDirectory(options: {
  jiraConnectionId?: string;
  gitlabConnectionId?: string;
}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (approved?: boolean) =>
      syncPeopleDirectory({
        jiraConnectionId: options.jiraConnectionId,
        gitlabConnectionId: options.gitlabConnectionId,
        jiraApproved: Boolean(approved),
        gitlabApproved: Boolean(approved),
        onPageSaved: () => {
          void queryClient.invalidateQueries({ queryKey: peopleQueryKey });
          void queryClient.invalidateQueries({ queryKey: ['local', 'source-users'] });
        },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: peopleQueryKey });
      void queryClient.invalidateQueries({ queryKey: ['local', 'source-users'] });
    },
  });
}

export function useSyncGitLab(connectionId: string | undefined) {
  const queryClient = useQueryClient();
  const [progress, setProgress] = useState<GitLabSyncProgress | null>(null);
  const mutation = useMutation({
    mutationFn: async (approved?: boolean) => {
      if (!connectionId) throw new Error('connectionId is required');
      return syncGitLab({
        connectionId,
        approved: Boolean(approved),
        onProgress: setProgress,
        onPageSaved: () => {
          void queryClient.invalidateQueries({ queryKey: gitlabDataQueryKey(connectionId) });
          void queryClient.invalidateQueries({ queryKey: peopleQueryKey });
          void queryClient.invalidateQueries({ queryKey: sourceUsersQueryKey(connectionId) });
        },
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: gitlabDataQueryKey(connectionId) });
      void queryClient.invalidateQueries({ queryKey: peopleQueryKey });
      void queryClient.invalidateQueries({ queryKey: sourceUsersQueryKey(connectionId) });
    },
  });
  return { ...mutation, progress };
}
