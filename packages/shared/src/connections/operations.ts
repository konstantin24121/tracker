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
  gitlab: [],
  slack: [],
};

export function defaultPermissions(
  kind: SourceKind,
): Record<string, ConnectionOperation['defaultMode']> {
  return Object.fromEntries(
    ConnectionOperations[kind].map((operation) => [operation.id, operation.defaultMode]),
  );
}
