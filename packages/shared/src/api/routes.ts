/** Публичные пути HTTP API (как их видит браузер, через gateway). */
export const ApiRoutes = {
  health: '/api/health',
  auth: {
    googleStart: '/api/auth/google/start',
    googleCallback: '/api/auth/google/callback',
    refresh: '/api/auth/refresh',
    logout: '/api/auth/logout',
    me: '/api/auth/me',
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
