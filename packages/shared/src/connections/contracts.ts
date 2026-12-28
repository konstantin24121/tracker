import { z } from 'zod';
import {
  Connection,
  ConnectionOperation,
  ConnectionPermissionMode,
  SourceKind,
} from '../domain/source.js';

export const ConnectionCatalogItem = z.object({
  kind: SourceKind,
  oauthConfigured: z.boolean(),
  tokenAuthSupported: z.boolean(),
  operations: z.array(ConnectionOperation),
  connection: Connection.nullable(),
});
export type ConnectionCatalogItem = z.infer<typeof ConnectionCatalogItem>;

export const ConnectionsCatalogResponse = z.object({
  items: z.array(ConnectionCatalogItem),
});
export type ConnectionsCatalogResponse = z.infer<typeof ConnectionsCatalogResponse>;

export const ConnectionResponse = z.object({
  connection: Connection,
  operations: z.array(ConnectionOperation),
});
export type ConnectionResponse = z.infer<typeof ConnectionResponse>;

export const UpdateConnectionPermissionsBody = z.object({
  permissions: z.record(z.string(), ConnectionPermissionMode),
});
export type UpdateConnectionPermissionsBody = z.infer<typeof UpdateConnectionPermissionsBody>;

export const DisconnectConnectionResponse = z.object({
  ok: z.literal(true),
});
export type DisconnectConnectionResponse = z.infer<typeof DisconnectConnectionResponse>;

export const ConnectionOAuthStartQuery = z.object({
  returnTo: z.string().optional(),
});
export type ConnectionOAuthStartQuery = z.infer<typeof ConnectionOAuthStartQuery>;

export const ConnectJiraTokenBody = z.object({
  baseUrl: z.url(),
  email: z.email(),
  apiToken: z.string().min(1),
});
export type ConnectJiraTokenBody = z.infer<typeof ConnectJiraTokenBody>;

export const ConnectGitLabTokenBody = z.object({
  baseUrl: z.url(),
  apiToken: z.string().min(1),
});
export type ConnectGitLabTokenBody = z.infer<typeof ConnectGitLabTokenBody>;

export const ConnectSlackTokenBody = z.object({
  baseUrl: z.url(),
  apiToken: z.string().min(1),
});
export type ConnectSlackTokenBody = z.infer<typeof ConnectSlackTokenBody>;

/** Коды ошибок OAuth коннекшена: передаются во фронтенд через `?connectionError=`. */
export const ConnectionErrorCode = z.enum([
  'oauth_denied',
  'oauth_state_mismatch',
  'oauth_exchange_failed',
  'oauth_not_configured',
  'oauth_no_site',
]);
export type ConnectionErrorCode = z.infer<typeof ConnectionErrorCode>;

/** Профиль пользователя Jira: поля, которые отдаёт REST и которые кладём в локальную базу. */
export const JiraUser = z.object({
  accountId: z.string(),
  displayName: z.string(),
  emailAddress: z.string().nullable(),
  username: z.string().nullable(),
  avatarUrl: z.string().nullable(),
  profileUrl: z.string().nullable(),
  timeZone: z.string().nullable(),
  locale: z.string().nullable(),
  active: z.boolean().nullable(),
  accountType: z.string().nullable(),
  groups: z.array(z.string()),
  applicationRoles: z.array(z.string()),
});
export type JiraUser = z.infer<typeof JiraUser>;

export const JiraMyselfResponse = JiraUser;
export type JiraMyselfResponse = JiraUser;

export const JiraProject = z.object({
  id: z.string(),
  key: z.string(),
  name: z.string(),
});
export type JiraProject = z.infer<typeof JiraProject>;

export const JiraProjectsResponse = z.object({
  projects: z.array(JiraProject),
});
export type JiraProjectsResponse = z.infer<typeof JiraProjectsResponse>;

export const JiraIssue = z.object({
  id: z.string(),
  key: z.string(),
  summary: z.string(),
  status: z.string().nullable(),
  assignee: JiraUser.nullable(),
  reporter: JiraUser.nullable(),
  updatedAt: z.string().nullable(),
  url: z.url().nullable(),
});
export type JiraIssue = z.infer<typeof JiraIssue>;

export const JiraIssueResponse = z.object({
  issue: JiraIssue,
});
export type JiraIssueResponse = z.infer<typeof JiraIssueResponse>;

export const JiraSearchQuery = z.object({
  jql: z.string().min(1),
  approved: z
    .enum(['true', 'false'])
    .optional()
    .transform((value) => value === 'true'),
});
export type JiraSearchQuery = z.infer<typeof JiraSearchQuery>;

export const JiraSearchResponse = z.object({
  issues: z.array(JiraIssue),
});
export type JiraSearchResponse = z.infer<typeof JiraSearchResponse>;

export const JiraIssuesQuery = z.object({
  approved: z
    .enum(['true', 'false'])
    .optional()
    .transform((value) => value === 'true'),
  updatedSince: z.iso.datetime().optional(),
  nextPageToken: z.string().min(1).optional(),
});
export type JiraIssuesQuery = z.infer<typeof JiraIssuesQuery>;

export const JiraIssuesResponse = z.object({
  issues: z.array(JiraIssue),
  nextPageToken: z.string().nullable(),
  isLast: z.boolean(),
});
export type JiraIssuesResponse = z.infer<typeof JiraIssuesResponse>;

export const ConnectionApiQuery = z.object({
  approved: z
    .enum(['true', 'false'])
    .optional()
    .transform((value) => value === 'true'),
});
export type ConnectionApiQuery = z.infer<typeof ConnectionApiQuery>;

export const JiraUsersQuery = z.object({
  approved: z
    .enum(['true', 'false'])
    .optional()
    .transform((value) => value === 'true'),
  accountIds: z.string().min(1).optional(),
  query: z.string().min(1).optional(),
  nextPageToken: z.string().min(1).optional(),
});
export type JiraUsersQuery = z.infer<typeof JiraUsersQuery>;

export const JiraUsersResponse = z.object({
  users: z.array(JiraUser),
  nextPageToken: z.string().nullable(),
  isLast: z.boolean(),
});
export type JiraUsersResponse = z.infer<typeof JiraUsersResponse>;

const approvedQuery = z
  .enum(['true', 'false'])
  .optional()
  .transform((value) => value === 'true');

/** Профиль пользователя GitLab: поля REST, которые кладём в локальную базу. */
export const GitLabUser = z.object({
  id: z.string(),
  username: z.string(),
  displayName: z.string(),
  email: z.string().nullable(),
  avatarUrl: z.string().nullable(),
  profileUrl: z.string().nullable(),
  state: z.string().nullable(),
});
export type GitLabUser = z.infer<typeof GitLabUser>;

export const GitLabMyselfResponse = GitLabUser;
export type GitLabMyselfResponse = GitLabUser;

export const GitLabProject = z.object({
  id: z.string(),
  name: z.string(),
  pathWithNamespace: z.string(),
  description: z.string().nullable(),
  defaultBranch: z.string().nullable(),
  visibility: z.string().nullable(),
  lastActivityAt: z.string().nullable(),
  url: z.url().nullable(),
});
export type GitLabProject = z.infer<typeof GitLabProject>;

export const GitLabProjectsResponse = z.object({
  projects: z.array(GitLabProject),
  nextPageToken: z.string().nullable(),
  isLast: z.boolean(),
});
export type GitLabProjectsResponse = z.infer<typeof GitLabProjectsResponse>;

export const GitLabBranch = z.object({
  name: z.string(),
  projectId: z.string(),
  projectPath: z.string(),
  default: z.boolean(),
  protected: z.boolean(),
  merged: z.boolean(),
  commitSha: z.string().nullable(),
  commitTitle: z.string().nullable(),
  committedAt: z.string().nullable(),
  url: z.url().nullable(),
});
export type GitLabBranch = z.infer<typeof GitLabBranch>;

export const GitLabBranchesResponse = z.object({
  branches: z.array(GitLabBranch),
  nextPageToken: z.string().nullable(),
  isLast: z.boolean(),
});
export type GitLabBranchesResponse = z.infer<typeof GitLabBranchesResponse>;

export const GitLabMergeRequest = z.object({
  id: z.string(),
  iid: z.string(),
  projectId: z.string(),
  projectPath: z.string().nullable(),
  title: z.string(),
  state: z.string(),
  sourceBranch: z.string(),
  targetBranch: z.string(),
  author: GitLabUser.nullable(),
  assignees: z.array(GitLabUser),
  reviewers: z.array(GitLabUser),
  updatedAt: z.string().nullable(),
  url: z.url().nullable(),
});
export type GitLabMergeRequest = z.infer<typeof GitLabMergeRequest>;

export const GitLabMergeRequestResponse = z.object({
  mergeRequest: GitLabMergeRequest,
});
export type GitLabMergeRequestResponse = z.infer<typeof GitLabMergeRequestResponse>;

export const GitLabMergeRequestsResponse = z.object({
  mergeRequests: z.array(GitLabMergeRequest),
  nextPageToken: z.string().nullable(),
  isLast: z.boolean(),
});
export type GitLabMergeRequestsResponse = z.infer<typeof GitLabMergeRequestsResponse>;

export const GitLabPipeline = z.object({
  id: z.string(),
  projectId: z.string(),
  projectPath: z.string().nullable(),
  sha: z.string().nullable(),
  ref: z.string().nullable(),
  status: z.string().nullable(),
  source: z.string().nullable(),
  updatedAt: z.string().nullable(),
  url: z.url().nullable(),
});
export type GitLabPipeline = z.infer<typeof GitLabPipeline>;

export const GitLabPipelinesResponse = z.object({
  pipelines: z.array(GitLabPipeline),
  nextPageToken: z.string().nullable(),
  isLast: z.boolean(),
});
export type GitLabPipelinesResponse = z.infer<typeof GitLabPipelinesResponse>;

export const GitLabPageQuery = z.object({
  approved: approvedQuery,
  updatedSince: z.iso.datetime().optional(),
  nextPageToken: z.string().min(1).optional(),
});
export type GitLabPageQuery = z.infer<typeof GitLabPageQuery>;

export const GitLabBranchesQuery = z.object({
  approved: approvedQuery,
  nextPageToken: z.string().min(1).optional(),
});
export type GitLabBranchesQuery = z.infer<typeof GitLabBranchesQuery>;

export const GitLabUsersQuery = z.object({
  approved: approvedQuery,
  ids: z.string().min(1).optional(),
  search: z.string().min(1).optional(),
  nextPageToken: z.string().min(1).optional(),
});
export type GitLabUsersQuery = z.infer<typeof GitLabUsersQuery>;

export const GitLabUsersResponse = z.object({
  users: z.array(GitLabUser),
  nextPageToken: z.string().nullable(),
  isLast: z.boolean(),
});
export type GitLabUsersResponse = z.infer<typeof GitLabUsersResponse>;

/** Профиль пользователя Slack: поля Web API, которые кладём в локальную базу. */
export const SlackUser = z.object({
  id: z.string(),
  username: z.string(),
  displayName: z.string(),
  email: z.string().nullable(),
  avatarUrl: z.string().nullable(),
  profileUrl: z.string().nullable(),
  timeZone: z.string().nullable(),
  locale: z.string().nullable(),
  active: z.boolean().nullable(),
  accountType: z.string().nullable(),
});
export type SlackUser = z.infer<typeof SlackUser>;

export const SlackMyselfResponse = SlackUser;
export type SlackMyselfResponse = SlackUser;

export const SlackChannel = z.object({
  id: z.string(),
  name: z.string(),
  isPrivate: z.boolean(),
  isIm: z.boolean(),
  isMpim: z.boolean(),
  memberCount: z.number().nullable(),
  updatedAt: z.string().nullable(),
  url: z.url().nullable(),
});
export type SlackChannel = z.infer<typeof SlackChannel>;

export const SlackChannelsResponse = z.object({
  channels: z.array(SlackChannel),
  nextPageToken: z.string().nullable(),
  isLast: z.boolean(),
});
export type SlackChannelsResponse = z.infer<typeof SlackChannelsResponse>;

export const SlackMessage = z.object({
  id: z.string(),
  channelId: z.string(),
  channelName: z.string().nullable(),
  ts: z.string(),
  threadTs: z.string().nullable(),
  userId: z.string().nullable(),
  user: SlackUser.nullable(),
  text: z.string(),
  replyCount: z.number().nullable(),
  updatedAt: z.string().nullable(),
  url: z.url().nullable(),
  linkedUrls: z.array(z.string()),
});
export type SlackMessage = z.infer<typeof SlackMessage>;

export const SlackMessagesResponse = z.object({
  messages: z.array(SlackMessage),
  nextPageToken: z.string().nullable(),
  isLast: z.boolean(),
});
export type SlackMessagesResponse = z.infer<typeof SlackMessagesResponse>;

export const SlackThreadResponse = z.object({
  messages: z.array(SlackMessage),
});
export type SlackThreadResponse = z.infer<typeof SlackThreadResponse>;

export const SlackSearchQuery = z.object({
  approved: approvedQuery,
  query: z.string().min(1),
  nextPageToken: z.string().min(1).optional(),
});
export type SlackSearchQuery = z.infer<typeof SlackSearchQuery>;

export const SlackSearchResponse = z.object({
  messages: z.array(SlackMessage),
  nextPageToken: z.string().nullable(),
  isLast: z.boolean(),
});
export type SlackSearchResponse = z.infer<typeof SlackSearchResponse>;

export const SlackPageQuery = z.object({
  approved: approvedQuery,
  updatedSince: z.iso.datetime().optional(),
  nextPageToken: z.string().min(1).optional(),
});
export type SlackPageQuery = z.infer<typeof SlackPageQuery>;

export const SlackUsersQuery = z.object({
  approved: approvedQuery,
  ids: z.string().min(1).optional(),
  search: z.string().min(1).optional(),
  nextPageToken: z.string().min(1).optional(),
});
export type SlackUsersQuery = z.infer<typeof SlackUsersQuery>;

export const SlackUsersResponse = z.object({
  users: z.array(SlackUser),
  nextPageToken: z.string().nullable(),
  isLast: z.boolean(),
});
export type SlackUsersResponse = z.infer<typeof SlackUsersResponse>;
