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
    slackOAuthStart: '/api/connections/slack/oauth/start',
    slackOAuthCallback: '/api/connections/slack/oauth/callback',
    slackToken: '/api/connections/slack/token',
    slackMyself: (id: string) => `/api/connections/${id}/slack/myself`,
    slackChannels: (id: string) => `/api/connections/${id}/slack/channels`,
    slackMessages: (id: string, channelId: string) =>
      `/api/connections/${id}/slack/channels/${channelId}/messages`,
    slackThread: (id: string, channelId: string, threadTs: string) =>
      `/api/connections/${id}/slack/channels/${channelId}/threads/${threadTs}`,
    slackSearch: (id: string) => `/api/connections/${id}/slack/search`,
    slackUsers: (id: string) => `/api/connections/${id}/slack/users`,
  },
  agent: {
    catalog: '/api/agent/connections',
    token: (kind: string) => `/api/agent/connections/${kind}/token`,
    byId: (id: string) => `/api/agent/connections/${id}`,
    models: (id: string) => `/api/agent/connections/${id}/models`,
    conversations: (flowId: string) =>
      `/api/agent/conversations?flowId=${encodeURIComponent(flowId)}`,
    createConversation: '/api/agent/conversations',
    conversation: (id: string) => `/api/agent/conversations/${id}`,
    chat: '/api/agent/chat',
    cancelChat: '/api/agent/chat/cancel',
    transcribe: '/api/agent/transcribe',
  },
  flows: {
    list: '/api/flows',
    create: '/api/flows',
    byId: (id: string) => `/api/flows/${id}`,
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
  ApiRoutes.connections.slackOAuthCallback,
];
