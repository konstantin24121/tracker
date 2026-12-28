import { z } from 'zod';
import {
  isServiceAccount,
  type GitLabBranch,
  type GitLabMergeRequest,
  type GitLabMyselfResponse,
  type GitLabPipeline,
  type GitLabProject,
  type GitLabUser,
} from '@tacker/shared';

/** GitLab отдаёт отсутствующие строки как `null`, а не опускает поле. */
const optionalText = z.string().nullish();

const UserPayload = z.object({
  id: z.number().or(z.string()),
  username: optionalText,
  name: optionalText,
  email: optionalText,
  public_email: optionalText,
  avatar_url: optionalText,
  web_url: optionalText,
  state: optionalText,
  bot: z.boolean().nullish(),
});

const ProjectPayload = z.object({
  id: z.number().or(z.string()),
  name: optionalText,
  path_with_namespace: optionalText,
  description: optionalText,
  default_branch: optionalText,
  visibility: optionalText,
  last_activity_at: optionalText,
  web_url: optionalText,
});

const BranchPayload = z.object({
  name: z.string(),
  default: z.boolean().nullish(),
  protected: z.boolean().nullish(),
  merged: z.boolean().nullish(),
  web_url: optionalText,
  commit: z
    .object({
      id: optionalText,
      title: optionalText,
      committed_date: optionalText,
    })
    .nullish(),
});

const MergeRequestPayload = z.object({
  id: z.number().or(z.string()),
  iid: z.number().or(z.string()),
  project_id: z.number().or(z.string()),
  title: optionalText,
  state: optionalText,
  source_branch: optionalText,
  target_branch: optionalText,
  author: UserPayload.nullish(),
  assignees: z.array(UserPayload).nullish(),
  reviewers: z.array(UserPayload).nullish(),
  updated_at: optionalText,
  web_url: optionalText,
  references: z
    .object({
      full: optionalText,
    })
    .nullish(),
});

const PipelinePayload = z.object({
  id: z.number().or(z.string()),
  project_id: z.number().or(z.string()).nullish(),
  sha: optionalText,
  ref: optionalText,
  status: optionalText,
  source: optionalText,
  updated_at: optionalText,
  web_url: optionalText,
});

const PAGE_SIZE = 100;
const USER_FETCH_CONCURRENCY = 4;
export const GITLAB_USERS_BATCH_LIMIT = 50;
/** Перекрытие курсора: GitLab и часы клиента не гарантируют ту же миллисекунду, что метка синка. */
const INCREMENTAL_OVERLAP_MS = 2 * 60 * 1000;

export interface GitLabSession {
  method: 'api_token';
  apiToken: string;
  baseUrl: string;
}

export class GitLabApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export interface GitLabPage<T> {
  items: T[];
  nextPageToken: string | null;
  isLast: boolean;
}

function asId(value: number | string): string {
  return String(value);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function apiUrl(session: GitLabSession, path: string): string {
  const base = session.baseUrl.replace(/\/+$/, '');
  return `${base}/api/v4${path}`;
}

function toGitLabUser(payload: z.infer<typeof UserPayload>): GitLabUser | null {
  const id = asId(payload.id);
  const username = payload.username?.trim() || id;
  const rawName = payload.name?.trim() || '';
  const displayName = rawName && rawName !== '****' ? rawName : username;
  if (payload.bot === true || isServiceAccount({ username, displayName, accountType: null })) {
    return null;
  }
  return {
    id,
    username,
    displayName,
    email: payload.email?.trim() || payload.public_email?.trim() || null,
    avatarUrl: payload.avatar_url?.trim() || null,
    profileUrl: payload.web_url?.trim() || null,
    state: payload.state ?? null,
  };
}

function projectPathFromUrl(webUrl: string | null | undefined, fallback: string): string {
  if (!webUrl) return fallback;
  try {
    const path = new URL(webUrl).pathname.replace(/^\/+|\/+$/g, '');
    return path || fallback;
  } catch {
    return fallback;
  }
}

function toProject(payload: z.infer<typeof ProjectPayload>): GitLabProject {
  const id = asId(payload.id);
  const pathWithNamespace = payload.path_with_namespace?.trim() || id;
  return {
    id,
    name: payload.name?.trim() || pathWithNamespace,
    pathWithNamespace,
    description: payload.description?.trim() || null,
    defaultBranch: payload.default_branch ?? null,
    visibility: payload.visibility ?? null,
    lastActivityAt: payload.last_activity_at ?? null,
    url: payload.web_url ?? null,
  };
}

function toBranch(
  project: { id: string; pathWithNamespace: string; url: string | null },
  payload: z.infer<typeof BranchPayload>,
): GitLabBranch {
  const encodedProject = project.pathWithNamespace
    .split('/')
    .map((part) => encodeURIComponent(part))
    .join('/');
  const branchUrl =
    payload.web_url ??
    (project.url
      ? `${project.url.replace(/\/+$/, '')}/-/tree/${encodeURIComponent(payload.name)}`
      : null);
  return {
    name: payload.name,
    projectId: project.id,
    projectPath: project.pathWithNamespace || encodedProject,
    default: payload.default === true,
    protected: payload.protected === true,
    merged: payload.merged === true,
    commitSha: payload.commit?.id ?? null,
    commitTitle: payload.commit?.title ?? null,
    committedAt: payload.commit?.committed_date ?? null,
    url: branchUrl,
  };
}

function toMergeRequest(payload: z.infer<typeof MergeRequestPayload>): GitLabMergeRequest {
  const projectId = asId(payload.project_id);
  const projectPath =
    payload.references?.full?.split('!')[0]?.trim() ||
    projectPathFromUrl(payload.web_url, projectId);
  return {
    id: asId(payload.id),
    iid: asId(payload.iid),
    projectId,
    projectPath,
    title: payload.title?.trim() || `!${asId(payload.iid)}`,
    state: payload.state ?? 'opened',
    sourceBranch: payload.source_branch ?? '',
    targetBranch: payload.target_branch ?? '',
    author: payload.author ? toGitLabUser(payload.author) : null,
    assignees: (payload.assignees ?? [])
      .map((user) => toGitLabUser(user))
      .filter((user): user is GitLabUser => user !== null),
    reviewers: (payload.reviewers ?? [])
      .map((user) => toGitLabUser(user))
      .filter((user): user is GitLabUser => user !== null),
    updatedAt: payload.updated_at ?? null,
    url: payload.web_url ?? null,
  };
}

function toPipeline(
  project: { id: string; pathWithNamespace: string | null },
  payload: z.infer<typeof PipelinePayload>,
): GitLabPipeline {
  return {
    id: asId(payload.id),
    projectId: payload.project_id != null ? asId(payload.project_id) : project.id,
    projectPath: project.pathWithNamespace,
    sha: payload.sha ?? null,
    ref: payload.ref ?? null,
    status: payload.status ?? null,
    source: payload.source ?? null,
    updatedAt: payload.updated_at ?? null,
    url: payload.web_url ?? null,
  };
}

function incrementalSince(updatedSince?: string): string | undefined {
  if (!updatedSince) return undefined;
  const sinceMs = Date.parse(updatedSince);
  if (!Number.isFinite(sinceMs)) {
    throw new Error('Некорректная метка синхронизации');
  }
  return new Date(Math.max(0, sinceMs - INCREMENTAL_OVERLAP_MS)).toISOString();
}

function pageFromToken(nextPageToken?: string): number {
  if (!nextPageToken) return 1;
  const page = Number(nextPageToken);
  if (!Number.isInteger(page) || page < 1) {
    throw new GitLabApiError(400, 'Некорректный курсор страницы GitLab');
  }
  return page;
}

function nextPageFromHeaders(
  headers: Headers,
  currentPage: number,
  itemCount: number,
): {
  nextPageToken: string | null;
  isLast: boolean;
} {
  const next = headers.get('x-next-page')?.trim();
  if (next) return { nextPageToken: next, isLast: false };
  if (itemCount < PAGE_SIZE) return { nextPageToken: null, isLast: true };
  const totalPages = Number(headers.get('x-total-pages'));
  if (Number.isInteger(totalPages) && currentPage >= totalPages) {
    return { nextPageToken: null, isLast: true };
  }
  if (itemCount === PAGE_SIZE) {
    return { nextPageToken: String(currentPage + 1), isLast: false };
  }
  return { nextPageToken: null, isLast: true };
}

async function gitlabRequest(
  session: GitLabSession,
  path: string,
): Promise<{ json: unknown; headers: Headers }> {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const response = await fetch(apiUrl(session, path), {
      headers: {
        'PRIVATE-TOKEN': session.apiToken,
        accept: 'application/json',
      },
    });

    if (response.status === 429 && attempt < 3) {
      const retryAfter = Number(response.headers.get('retry-after'));
      await sleep(Number.isFinite(retryAfter) ? retryAfter * 1000 : 500 * 2 ** attempt);
      continue;
    }

    if (!response.ok) {
      throw new GitLabApiError(
        response.status,
        `GitLab API ответил ${response.status}: ${await response.text()}`,
      );
    }
    return { json: await response.json(), headers: response.headers };
  }

  throw new GitLabApiError(429, 'GitLab API превысил лимит запросов');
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

export async function fetchGitLabMyself(session: GitLabSession): Promise<GitLabMyselfResponse> {
  const payload = UserPayload.parse((await gitlabRequest(session, '/user')).json);
  const user = toGitLabUser(payload);
  if (!user) {
    throw new GitLabApiError(502, 'GitLab не вернул идентификатор текущего пользователя');
  }
  return user;
}

export async function fetchGitLabUser(
  session: GitLabSession,
  userId: string,
): Promise<GitLabUser | null> {
  try {
    const payload = UserPayload.parse(
      (await gitlabRequest(session, `/users/${encodeURIComponent(userId)}`)).json,
    );
    return toGitLabUser(payload);
  } catch (error) {
    if (error instanceof GitLabApiError && (error.status === 404 || error.status === 403)) {
      return null;
    }
    throw error;
  }
}

export async function fetchGitLabUsers(
  session: GitLabSession,
  userIds: string[],
): Promise<GitLabUser[]> {
  const unique = [...new Set(userIds.map((id) => id.trim()).filter(Boolean))].slice(
    0,
    GITLAB_USERS_BATCH_LIMIT,
  );
  const users = await mapPool(unique, USER_FETCH_CONCURRENCY, (userId) =>
    fetchGitLabUser(session, userId),
  );
  return users.filter((user): user is GitLabUser => user !== null);
}

function parseGitLabUserList(payload: unknown): GitLabUser[] {
  return z
    .array(UserPayload)
    .parse(payload)
    .map((row) => toGitLabUser(row))
    .filter((user): user is GitLabUser => user !== null);
}

async function readGitLabUserDirectory(
  session: GitLabSession,
  path: string,
): Promise<{ users: GitLabUser[]; headers: Headers } | null> {
  try {
    const payload = await gitlabRequest(session, path);
    return { users: parseGitLabUserList(payload.json), headers: payload.headers };
  } catch (error) {
    if (error instanceof GitLabApiError && (error.status === 403 || error.status === 404)) {
      return null;
    }
    throw error;
  }
}

export async function listGitLabUsersPage(
  session: GitLabSession,
  options: { search?: string; nextPageToken?: string } = {},
): Promise<GitLabPage<GitLabUser>> {
  const page = pageFromToken(options.nextPageToken);
  const params = new URLSearchParams({
    per_page: String(PAGE_SIZE),
    page: String(page),
  });
  if (options.search?.trim()) params.set('search', options.search.trim());
  const listed = await readGitLabUserDirectory(session, `/users?${params.toString()}`);
  if (!listed) return { items: [], nextPageToken: null, isLast: true };
  return {
    items: listed.users,
    ...nextPageFromHeaders(listed.headers, page, listed.users.length),
  };
}

export async function fetchGitLabProject(
  session: GitLabSession,
  projectId: string,
): Promise<GitLabProject> {
  const payload = ProjectPayload.parse(
    (await gitlabRequest(session, `/projects/${encodeURIComponent(projectId)}`)).json,
  );
  return toProject(payload);
}

export async function listGitLabProjectsPage(
  session: GitLabSession,
  options: { updatedSince?: string; nextPageToken?: string } = {},
): Promise<GitLabPage<GitLabProject>> {
  const page = pageFromToken(options.nextPageToken);
  const params = new URLSearchParams({
    membership: 'true',
    simple: 'false',
    per_page: String(PAGE_SIZE),
    page: String(page),
    order_by: 'last_activity_at',
    sort: 'desc',
  });
  const since = incrementalSince(options.updatedSince);
  if (since) params.set('last_activity_after', since);

  const response = await gitlabRequest(session, `/projects?${params.toString()}`);
  const items = z.array(ProjectPayload).parse(response.json).map(toProject);
  return { items, ...nextPageFromHeaders(response.headers, page, items.length) };
}

export async function listGitLabBranchesPage(
  session: GitLabSession,
  projectId: string,
  options: { nextPageToken?: string } = {},
): Promise<GitLabPage<GitLabBranch>> {
  const project = await fetchGitLabProject(session, projectId);
  const page = pageFromToken(options.nextPageToken);
  const params = new URLSearchParams({
    per_page: String(PAGE_SIZE),
    page: String(page),
  });
  const response = await gitlabRequest(
    session,
    `/projects/${encodeURIComponent(projectId)}/repository/branches?${params.toString()}`,
  );
  const items = z
    .array(BranchPayload)
    .parse(response.json)
    .map((branch) => toBranch(project, branch));
  return { items, ...nextPageFromHeaders(response.headers, page, items.length) };
}

export async function listGitLabMergeRequestsPage(
  session: GitLabSession,
  options: { updatedSince?: string; nextPageToken?: string } = {},
): Promise<GitLabPage<GitLabMergeRequest>> {
  const page = pageFromToken(options.nextPageToken);
  const params = new URLSearchParams({
    scope: 'all',
    state: 'all',
    per_page: String(PAGE_SIZE),
    page: String(page),
    order_by: 'updated_at',
    sort: 'desc',
  });
  const since = incrementalSince(options.updatedSince);
  if (since) {
    params.set('updated_after', since);
    params.set('sort', 'asc');
  }

  const response = await gitlabRequest(session, `/merge_requests?${params.toString()}`);
  const items = z.array(MergeRequestPayload).parse(response.json).map(toMergeRequest);
  return { items, ...nextPageFromHeaders(response.headers, page, items.length) };
}

export async function fetchGitLabMergeRequest(
  session: GitLabSession,
  projectId: string,
  iid: string,
): Promise<GitLabMergeRequest> {
  const payload = MergeRequestPayload.parse(
    (
      await gitlabRequest(
        session,
        `/projects/${encodeURIComponent(projectId)}/merge_requests/${encodeURIComponent(iid)}`,
      )
    ).json,
  );
  return toMergeRequest(payload);
}

export async function listGitLabPipelinesPage(
  session: GitLabSession,
  projectId: string,
  options: { updatedSince?: string; nextPageToken?: string; projectPath?: string | null } = {},
): Promise<GitLabPage<GitLabPipeline>> {
  const page = pageFromToken(options.nextPageToken);
  const params = new URLSearchParams({
    per_page: String(PAGE_SIZE),
    page: String(page),
    order_by: 'updated_at',
    sort: 'desc',
  });
  const since = incrementalSince(options.updatedSince);
  if (since) {
    params.set('updated_after', since);
    params.set('sort', 'asc');
  }

  const response = await gitlabRequest(
    session,
    `/projects/${encodeURIComponent(projectId)}/pipelines?${params.toString()}`,
  );
  const items = z
    .array(PipelinePayload)
    .parse(response.json)
    .map((pipeline) =>
      toPipeline({ id: projectId, pathWithNamespace: options.projectPath ?? null }, pipeline),
    );
  return { items, ...nextPageFromHeaders(response.headers, page, items.length) };
}

export function normalizeGitLabBaseUrl(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'https:') {
    throw new Error('GitLab URL должен начинаться с https://');
  }
  let path = url.pathname.replace(/\/+$/, '');
  if (path.endsWith('/api/v4')) path = path.slice(0, -'/api/v4'.length);
  if (path === '/') path = '';
  return `${url.origin}${path}`;
}
