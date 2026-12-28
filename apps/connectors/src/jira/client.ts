import { z } from 'zod';
import {
  isServiceAccount,
  type JiraIssue,
  type JiraMyselfResponse,
  type JiraProject,
  type JiraUser,
} from '@tacker/shared';

const NamedItem = z.object({
  name: z.string().optional(),
  key: z.string().optional(),
});

const UserPayload = z.object({
  accountId: z.string().optional(),
  key: z.string().optional(),
  name: z.string().optional(),
  displayName: z.string().optional(),
  emailAddress: z.string().optional(),
  timeZone: z.string().optional(),
  locale: z.string().optional(),
  active: z.boolean().optional(),
  accountType: z.string().optional(),
  avatarUrls: z
    .object({
      '48x48': z.string().optional(),
      '32x32': z.string().optional(),
      '24x24': z.string().optional(),
      '16x16': z.string().optional(),
    })
    .optional(),
  groups: z
    .object({
      items: z.array(NamedItem).optional(),
    })
    .optional(),
  applicationRoles: z
    .object({
      items: z.array(NamedItem).optional(),
    })
    .optional(),
});

const ServerInfoPayload = z.object({
  baseUrl: z.string().optional(),
  serverTitle: z.string().optional(),
});

const ProjectSearchPayload = z.object({
  values: z
    .array(
      z.object({
        id: z.string(),
        key: z.string(),
        name: z.string(),
      }),
    )
    .default([]),
});

const IssuePayload = z.object({
  id: z.string(),
  key: z.string(),
  fields: z
    .object({
      summary: z.string().optional(),
      status: z.object({ name: z.string() }).nullable().optional(),
      assignee: UserPayload.nullable().optional(),
      reporter: UserPayload.nullable().optional(),
      updated: z.string().optional(),
    })
    .default({}),
});

const SearchPayload = z.object({
  issues: z.array(IssuePayload).default([]),
  nextPageToken: z.string().optional(),
  isLast: z.boolean().optional(),
});

const ISSUE_FIELDS = ['summary', 'status', 'assignee', 'reporter', 'updated'] as const;
const USER_EXPAND = 'groups,applicationRoles';
const USER_FETCH_CONCURRENCY = 4;
export const JIRA_USERS_BATCH_LIMIT = 50;
const SEARCH_PAGE_SIZE = 100;
const ALL_ACCESSIBLE_ISSUES_JQL = 'created >= "1970-01-01" ORDER BY updated DESC';
/** Перекрытие курсора: JQL и часы Jira не гарантируют ту же миллисекунду, что метка синка. */
const INCREMENTAL_OVERLAP_MS = 2 * 60 * 1000;

export type JiraSession =
  | { method: 'oauth'; cloudId: string; accessToken: string; baseUrl: string }
  | { method: 'api_token'; email: string; apiToken: string; baseUrl: string };

export class JiraApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

function issueUrl(baseUrl: string, key: string): string {
  return new URL(`/browse/${key}`, baseUrl).toString();
}

function jiraProfileUrl(baseUrl: string, externalId: string): string {
  return new URL(`/jira/people/${encodeURIComponent(externalId)}`, baseUrl).toString();
}

function namedValues(items: z.infer<typeof NamedItem>[] | undefined): string[] {
  if (!items) return [];
  return items
    .map((item) => item.name ?? item.key ?? '')
    .map((value) => value.trim())
    .filter(Boolean);
}

function toJiraUser(baseUrl: string, payload: z.infer<typeof UserPayload>): JiraUser | null {
  const accountId = payload.accountId ?? payload.key ?? payload.name;
  if (!accountId) return null;
  const avatarUrl =
    payload.avatarUrls?.['48x48'] ??
    payload.avatarUrls?.['32x32'] ??
    payload.avatarUrls?.['24x24'] ??
    payload.avatarUrls?.['16x16'] ??
    null;
  return {
    accountId,
    displayName: payload.displayName?.trim() || payload.name || accountId,
    emailAddress: payload.emailAddress?.trim() || null,
    username: payload.name?.trim() || payload.key?.trim() || null,
    avatarUrl,
    profileUrl: jiraProfileUrl(baseUrl, accountId),
    timeZone: payload.timeZone ?? null,
    locale: payload.locale ?? null,
    active: payload.active ?? null,
    accountType: payload.accountType ?? null,
    groups: namedValues(payload.groups?.items),
    applicationRoles: namedValues(payload.applicationRoles?.items),
  };
}

function toIssue(baseUrl: string, payload: z.infer<typeof IssuePayload>): JiraIssue {
  return {
    id: payload.id,
    key: payload.key,
    summary: payload.fields.summary ?? payload.key,
    status: payload.fields.status?.name ?? null,
    assignee: payload.fields.assignee ? toJiraUser(baseUrl, payload.fields.assignee) : null,
    reporter: payload.fields.reporter ? toJiraUser(baseUrl, payload.fields.reporter) : null,
    updatedAt: payload.fields.updated ?? null,
    url: issueUrl(baseUrl, payload.key),
  };
}

function requestUrl(session: JiraSession, path: string): string {
  if (session.method === 'oauth') {
    return `https://api.atlassian.com/ex/jira/${session.cloudId}${path}`;
  }
  return new URL(path, session.baseUrl).toString();
}

function authorizationHeader(session: JiraSession): string {
  if (session.method === 'oauth') return `Bearer ${session.accessToken}`;
  return `Basic ${Buffer.from(`${session.email}:${session.apiToken}`).toString('base64')}`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function jiraRequest(
  session: JiraSession,
  path: string,
  init: RequestInit = {},
): Promise<unknown> {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const response = await fetch(requestUrl(session, path), {
      ...init,
      headers: {
        authorization: authorizationHeader(session),
        accept: 'application/json',
        ...(init.body ? { 'content-type': 'application/json' } : {}),
        ...init.headers,
      },
    });

    if (response.status === 429 && attempt < 3) {
      const retryAfter = Number(response.headers.get('retry-after'));
      await sleep(Number.isFinite(retryAfter) ? retryAfter * 1000 : 500 * 2 ** attempt);
      continue;
    }

    if (!response.ok) {
      throw new JiraApiError(
        response.status,
        `Jira API ответил ${response.status}: ${await response.text()}`,
      );
    }
    return response.json();
  }

  throw new JiraApiError(429, 'Jira API превысил лимит запросов');
}

async function fetchJiraUserPayload(session: JiraSession, path: string): Promise<unknown> {
  try {
    return await jiraRequest(
      session,
      `${path}${path.includes('?') ? '&' : '?'}expand=${USER_EXPAND}`,
    );
  } catch (error) {
    if (error instanceof JiraApiError && (error.status === 400 || error.status === 403)) {
      return jiraRequest(session, path);
    }
    throw error;
  }
}

export async function fetchJiraMyself(session: JiraSession): Promise<JiraMyselfResponse> {
  const payload = UserPayload.parse(await fetchJiraUserPayload(session, '/rest/api/3/myself'));
  const user = toJiraUser(session.baseUrl, payload);
  if (!user) {
    throw new JiraApiError(502, 'Jira не вернула идентификатор текущего пользователя');
  }
  return user;
}

export async function fetchJiraUser(
  session: JiraSession,
  accountId: string,
): Promise<JiraUser | null> {
  try {
    const payload = UserPayload.parse(
      await fetchJiraUserPayload(
        session,
        `/rest/api/3/user?accountId=${encodeURIComponent(accountId)}`,
      ),
    );
    const user = toJiraUser(session.baseUrl, payload);
    if (!user || isServiceAccount(user)) return null;
    return user;
  } catch (error) {
    if (error instanceof JiraApiError && (error.status === 404 || error.status === 403)) {
      return null;
    }
    throw error;
  }
}

async function mapPool<T, R>(
  items: T[],
  concurrency: number,
  mapper: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = [];
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await mapper(items[index]!);
    }
  }
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

export async function fetchJiraUsers(
  session: JiraSession,
  accountIds: string[],
): Promise<JiraUser[]> {
  const unique = [...new Set(accountIds.map((id) => id.trim()).filter(Boolean))].slice(
    0,
    JIRA_USERS_BATCH_LIMIT,
  );
  const users = await mapPool(unique, USER_FETCH_CONCURRENCY, (accountId) =>
    fetchJiraUser(session, accountId),
  );
  return users.filter((user): user is JiraUser => user !== null);
}

const USER_LIST_PAGE_SIZE = 50;

function parseJiraUserList(session: JiraSession, payload: unknown): JiraUser[] {
  const rows = z.array(UserPayload).parse(payload);
  return rows
    .map((row) => toJiraUser(session.baseUrl, row))
    .filter((user): user is JiraUser => user !== null && user.accountType !== 'app');
}

function startAtFromToken(nextPageToken?: string): number {
  if (!nextPageToken) return 0;
  const startAt = Number(nextPageToken);
  if (!Number.isInteger(startAt) || startAt < 0) {
    throw new JiraApiError(400, 'Некорректный курсор списка пользователей Jira');
  }
  return startAt;
}

async function readJiraUserDirectory(
  session: JiraSession,
  path: string,
): Promise<JiraUser[] | null> {
  try {
    return parseJiraUserList(session, await jiraRequest(session, path));
  } catch (error) {
    if (error instanceof JiraApiError && (error.status === 403 || error.status === 404)) {
      return null;
    }
    throw error;
  }
}

export async function listJiraUsersPage(
  session: JiraSession,
  options: { nextPageToken?: string } = {},
): Promise<{ users: JiraUser[]; nextPageToken: string | null; isLast: boolean }> {
  const startAt = startAtFromToken(options.nextPageToken);
  const listed = await readJiraUserDirectory(
    session,
    `/rest/api/3/users/search?startAt=${startAt}&maxResults=${USER_LIST_PAGE_SIZE}`,
  );
  if (!listed) return { users: [], nextPageToken: null, isLast: true };
  const isLast = listed.length < USER_LIST_PAGE_SIZE;
  return {
    users: listed,
    nextPageToken: isLast ? null : String(startAt + listed.length),
    isLast,
  };
}

export async function searchJiraUsers(session: JiraSession, query: string): Promise<JiraUser[]> {
  const needle = query.trim();
  if (!needle) return [];
  const found = await readJiraUserDirectory(
    session,
    `/rest/api/3/user/search?query=${encodeURIComponent(needle)}&maxResults=20`,
  );
  return found ?? [];
}

export async function fetchJiraServerInfo(
  session: JiraSession,
): Promise<{ baseUrl: string | null; serverTitle: string | null }> {
  const payload = ServerInfoPayload.parse(await jiraRequest(session, '/rest/api/3/serverInfo'));
  return {
    baseUrl: payload.baseUrl ?? null,
    serverTitle: payload.serverTitle ?? null,
  };
}

export async function fetchJiraProjects(session: JiraSession): Promise<JiraProject[]> {
  const payload = ProjectSearchPayload.parse(
    await jiraRequest(session, '/rest/api/3/project/search?maxResults=50'),
  );
  return payload.values.map((project) => ({
    id: project.id,
    key: project.key,
    name: project.name,
  }));
}

export async function fetchJiraIssue(session: JiraSession, issueKey: string): Promise<JiraIssue> {
  const payload = IssuePayload.parse(
    await jiraRequest(
      session,
      `/rest/api/3/issue/${encodeURIComponent(issueKey)}?fields=${ISSUE_FIELDS.join(',')}`,
    ),
  );
  return toIssue(session.baseUrl, payload);
}

async function searchJiraPage(
  session: JiraSession,
  jql: string,
  nextPageToken?: string,
): Promise<z.infer<typeof SearchPayload>> {
  return SearchPayload.parse(
    await jiraRequest(session, '/rest/api/3/search/jql', {
      method: 'POST',
      body: JSON.stringify({
        jql,
        maxResults: SEARCH_PAGE_SIZE,
        fields: [...ISSUE_FIELDS],
        ...(nextPageToken ? { nextPageToken } : {}),
      }),
    }),
  );
}

export async function searchJiraIssues(session: JiraSession, jql: string): Promise<JiraIssue[]> {
  const payload = await searchJiraPage(session, jql);
  return payload.issues.map((issue) => toIssue(session.baseUrl, issue));
}

export function accessibleIssuesJql(updatedSince?: string): string {
  if (!updatedSince) return ALL_ACCESSIBLE_ISSUES_JQL;
  const sinceMs = Date.parse(updatedSince);
  if (!Number.isFinite(sinceMs)) {
    throw new Error('Некорректная метка синхронизации');
  }
  const cursor = Math.max(0, sinceMs - INCREMENTAL_OVERLAP_MS);
  return `updated >= ${cursor} ORDER BY updated ASC`;
}

export async function listJiraIssuesPage(
  session: JiraSession,
  options: { updatedSince?: string; nextPageToken?: string } = {},
): Promise<{ issues: JiraIssue[]; nextPageToken: string | null; isLast: boolean }> {
  const page = await searchJiraPage(
    session,
    accessibleIssuesJql(options.updatedSince),
    options.nextPageToken,
  );
  const isLast = page.isLast === true || !page.nextPageToken;
  return {
    issues: page.issues.map((issue) => toIssue(session.baseUrl, issue)),
    nextPageToken: isLast ? null : (page.nextPageToken ?? null),
    isLast,
  };
}

export function normalizeJiraBaseUrl(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'https:') {
    throw new Error('Jira URL должен начинаться с https://');
  }
  return url.origin;
}
