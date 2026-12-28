/** Публичные пути HTTP API (как их видит браузер, через gateway). */
export const ApiRoutes = {
  health: '/api/health',
  auth: {
    googleStart: '/api/auth/google/start',
    googleCallback: '/api/auth/google/callback',
    refresh: '/api/auth/refresh',
    logout: '/api/auth/logout',
    me: '/api/auth/me',
    userMatches: '/api/auth/user-matches',
  },
  connections: {
    catalog: '/api/connections',
    byId: (id: string) => `/api/connections/${id}`,
    permissions: (id: string) => `/api/connections/${id}/permissions`,
    jiraOAuthStart: '/api/connections/jira/oauth/start',
    jiraOAuthCallback: '/api/connections/jira/oauth/callback',
    jiraToken: '/api/connections/jira/token',
    jiraMyself: (id: string) => `/api/connections/${id}/jira/myself`,
    jiraProjects: (id: string) => `/api/connections/${id}/jira/projects`,
    jiraIssue: (id: string, issueKey: string) => `/api/connections/${id}/jira/issues/${issueKey}`,
    jiraIssues: (id: string) => `/api/connections/${id}/jira/issues`,
    jiraSearch: (id: string) => `/api/connections/${id}/jira/search`,
    jiraUsers: (id: string) => `/api/connections/${id}/jira/users`,
    gitlabToken: '/api/connections/gitlab/token',
    gitlabMyself: (id: string) => `/api/connections/${id}/gitlab/myself`,
    gitlabProjects: (id: string) => `/api/connections/${id}/gitlab/projects`,
    gitlabBranches: (id: string, projectId: string) =>
      `/api/connections/${id}/gitlab/projects/${projectId}/branches`,
    gitlabMergeRequests: (id: string) => `/api/connections/${id}/gitlab/merge-requests`,
    gitlabMergeRequest: (id: string, projectId: string, iid: string) =>
      `/api/connections/${id}/gitlab/projects/${projectId}/merge-requests/${iid}`,
    gitlabPipelines: (id: string, projectId: string) =>
      `/api/connections/${id}/gitlab/projects/${projectId}/pipelines`,
    gitlabUsers: (id: string) => `/api/connections/${id}/gitlab/users`,
  },
} as const;

/** Пути gateway, доступные без access-токена. */
export const PublicApiRoutes: readonly string[] = [
  ApiRoutes.health,
  ApiRoutes.auth.googleStart,
  ApiRoutes.auth.googleCallback,
  ApiRoutes.auth.refresh,
  ApiRoutes.auth.logout,
  ApiRoutes.connections.jiraOAuthCallback,
];
