import type { ConnectionOperation, SourceKind } from '../domain/source.js';

/** Каталог публичных операций. Пути — шаблоны; `{connectionId}` подставляет клиент. */
export const ConnectionOperations: Record<SourceKind, ConnectionOperation[]> = {
  jira: [
    {
      id: 'jira.myself',
      method: 'GET',
      path: '/api/connections/{connectionId}/jira/myself',
      defaultMode: 'always_allow',
    },
    {
      id: 'jira.listProjects',
      method: 'GET',
      path: '/api/connections/{connectionId}/jira/projects',
      defaultMode: 'always_allow',
    },
    {
      id: 'jira.getIssue',
      method: 'GET',
      path: '/api/connections/{connectionId}/jira/issues/{issueKey}',
      defaultMode: 'always_allow',
    },
    {
      id: 'jira.searchIssues',
      method: 'GET',
      path: '/api/connections/{connectionId}/jira/search',
      defaultMode: 'always_allow',
    },
    {
      id: 'jira.listIssues',
      method: 'GET',
      path: '/api/connections/{connectionId}/jira/issues',
      defaultMode: 'always_allow',
    },
    {
      id: 'jira.listUsers',
      method: 'GET',
      path: '/api/connections/{connectionId}/jira/users',
      defaultMode: 'always_allow',
    },
  ],
  gitlab: [
    {
      id: 'gitlab.myself',
      method: 'GET',
      path: '/api/connections/{connectionId}/gitlab/myself',
      defaultMode: 'always_allow',
    },
    {
      id: 'gitlab.listProjects',
      method: 'GET',
      path: '/api/connections/{connectionId}/gitlab/projects',
      defaultMode: 'always_allow',
    },
    {
      id: 'gitlab.listBranches',
      method: 'GET',
      path: '/api/connections/{connectionId}/gitlab/projects/{projectId}/branches',
      defaultMode: 'always_allow',
    },
    {
      id: 'gitlab.listMergeRequests',
      method: 'GET',
      path: '/api/connections/{connectionId}/gitlab/merge-requests',
      defaultMode: 'always_allow',
    },
    {
      id: 'gitlab.getMergeRequest',
      method: 'GET',
      path: '/api/connections/{connectionId}/gitlab/projects/{projectId}/merge-requests/{iid}',
      defaultMode: 'always_allow',
    },
    {
      id: 'gitlab.listPipelines',
      method: 'GET',
      path: '/api/connections/{connectionId}/gitlab/projects/{projectId}/pipelines',
      defaultMode: 'always_allow',
    },
    {
      id: 'gitlab.listUsers',
      method: 'GET',
      path: '/api/connections/{connectionId}/gitlab/users',
      defaultMode: 'always_allow',
    },
  ],
  slack: [],
};

export function defaultPermissions(
  kind: SourceKind,
): Record<string, ConnectionOperation['defaultMode']> {
  return Object.fromEntries(
    ConnectionOperations[kind].map((operation) => [operation.id, operation.defaultMode]),
  );
}
