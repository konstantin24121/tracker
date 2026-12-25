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
  accountIds: z.string().min(1),
});
export type JiraUsersQuery = z.infer<typeof JiraUsersQuery>;

export const JiraUsersResponse = z.object({
  users: z.array(JiraUser),
});
export type JiraUsersResponse = z.infer<typeof JiraUsersResponse>;
