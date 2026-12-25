import {
  ApiRoutes,
  JiraIssuesResponse,
  JiraMyselfResponse,
  JiraUsersResponse,
} from '@tacker/shared';
import { apiRequest } from '../api/client.js';
import {
  countStoredJiraIssues,
  deleteLegacySourceUsers,
  jiraUserToSourceUser,
  readJiraSyncMeta,
  readStoredJiraIssues,
  readStoredSourceUsers,
  upsertStoredJiraIssues,
  upsertStoredSourceUsers,
  writeJiraSyncMeta,
  type JiraSyncMeta,
} from '../storage/localDb.js';

export const FULL_SYNC_MAX_ISSUES = 5000;
const USER_BATCH_SIZE = 50;
/** Схема assignee/reporter. Старые строки с `legacy:` перечитываются один раз. */
const PEOPLE_SCHEMA = 1;

export type JiraSyncMode = 'full' | 'incremental';
export type JiraSyncStep = 'read-local' | 'fetch' | 'save' | 'people' | 'write-mark';

export interface JiraSyncProgress {
  mode: JiraSyncMode;
  step: JiraSyncStep;
  since: string | null;
  page: number;
  fetched: number;
  saved: number;
  peopleFetched: number;
  peopleTotal: number;
}

function issuesPath(
  connectionId: string,
  options: { approved: boolean; updatedSince?: string; nextPageToken?: string },
): string {
  const params = new URLSearchParams();
  if (options.approved) params.set('approved', 'true');
  if (options.updatedSince) params.set('updatedSince', options.updatedSince);
  if (options.nextPageToken) params.set('nextPageToken', options.nextPageToken);
  const query = params.toString();
  const path = ApiRoutes.connections.jiraIssues(connectionId);
  return query ? `${path}?${query}` : path;
}

function usersPath(connectionId: string, accountIds: string[], approved: boolean): string {
  const params = new URLSearchParams();
  if (approved) params.set('approved', 'true');
  params.set('accountIds', accountIds.join(','));
  return `${ApiRoutes.connections.jiraUsers(connectionId)}?${params.toString()}`;
}

function isLegacyAccountId(accountId: string | undefined): boolean {
  return Boolean(accountId?.startsWith('legacy:'));
}

function collectAccountIds(
  issues: Array<{ assignee: { accountId: string } | null; reporter: { accountId: string } | null }>,
): string[] {
  const ids = new Set<string>();
  for (const issue of issues) {
    if (issue.assignee?.accountId && !isLegacyAccountId(issue.assignee.accountId)) {
      ids.add(issue.assignee.accountId);
    }
    if (issue.reporter?.accountId && !isLegacyAccountId(issue.reporter.accountId)) {
      ids.add(issue.reporter.accountId);
    }
  }
  return [...ids];
}

function issuesNeedPeopleRewrite(
  issues: Array<{ assignee: { accountId: string } | null; reporter: { accountId: string } | null }>,
): boolean {
  return issues.some(
    (issue) =>
      isLegacyAccountId(issue.assignee?.accountId) || isLegacyAccountId(issue.reporter?.accountId),
  );
}

async function syncJiraPeople(options: {
  connectionId: string;
  approved: boolean;
  mode: JiraSyncMode;
  fetchedIssues: JiraIssuesResponse['issues'];
  onProgress: (progress: Pick<JiraSyncProgress, 'peopleFetched' | 'peopleTotal'>) => void;
}): Promise<void> {
  const { connectionId, approved, mode, fetchedIssues, onProgress } = options;
  const storedUsers = await readStoredSourceUsers(connectionId);
  const seedIssues =
    mode === 'full' || storedUsers.length === 0
      ? await readStoredJiraIssues(connectionId)
      : fetchedIssues;

  const seedUsers = seedIssues.flatMap((issue) =>
    [issue.assignee, issue.reporter].filter(
      (user): user is NonNullable<typeof user> =>
        Boolean(user) && !isLegacyAccountId(user?.accountId),
    ),
  );
  await upsertStoredSourceUsers(seedUsers.map((user) => jiraUserToSourceUser(connectionId, user)));

  let myselfId: string | null = null;
  try {
    const myself = await apiRequest(
      `${ApiRoutes.connections.jiraMyself(connectionId)}${approved ? '?approved=true' : ''}`,
      JiraMyselfResponse,
    );
    myselfId = myself.accountId;
    await upsertStoredSourceUsers([jiraUserToSourceUser(connectionId, myself)]);
  } catch {
    myselfId = null;
  }

  await deleteLegacySourceUsers();
  const accountIds = [
    ...new Set([...collectAccountIds(seedIssues), ...(myselfId ? [myselfId] : [])]),
  ];
  onProgress({ peopleFetched: 0, peopleTotal: accountIds.length });

  let peopleFetched = 0;
  for (let offset = 0; offset < accountIds.length; offset += USER_BATCH_SIZE) {
    const batch = accountIds.slice(offset, offset + USER_BATCH_SIZE);
    const payload = await apiRequest(usersPath(connectionId, batch, approved), JiraUsersResponse);
    await upsertStoredSourceUsers(
      payload.users.map((user) => jiraUserToSourceUser(connectionId, user)),
    );
    peopleFetched += batch.length;
    onProgress({ peopleFetched, peopleTotal: accountIds.length });
  }
}

export async function syncJiraIssues(options: {
  connectionId: string;
  approved: boolean;
  onProgress: (progress: JiraSyncProgress) => void;
  onPageSaved?: () => void;
}): Promise<JiraSyncMeta> {
  const { connectionId, approved, onProgress, onPageSaved } = options;

  onProgress({
    mode: 'full',
    step: 'read-local',
    since: null,
    page: 0,
    fetched: 0,
    saved: 0,
    peopleFetched: 0,
    peopleTotal: 0,
  });

  const previous = await readJiraSyncMeta(connectionId);
  const storedIssues = await readStoredJiraIssues(connectionId);
  const rewritePeople =
    previous?.peopleSchema !== PEOPLE_SCHEMA && issuesNeedPeopleRewrite(storedIssues);
  const since = rewritePeople ? null : (previous?.syncedAt ?? null);
  const mode: JiraSyncMode = since ? 'incremental' : 'full';

  let nextPageToken: string | undefined;
  let page = 0;
  let fetched = 0;
  let saved = 0;
  let truncated = false;
  const fetchedIssues: JiraIssuesResponse['issues'] = [];

  for (;;) {
    page += 1;
    onProgress({
      mode,
      step: 'fetch',
      since,
      page,
      fetched,
      saved,
      peopleFetched: 0,
      peopleTotal: 0,
    });
    const payload = await apiRequest(
      issuesPath(connectionId, {
        approved,
        updatedSince: since ?? undefined,
        nextPageToken,
      }),
      JiraIssuesResponse,
    );

    let issues = payload.issues;
    if (mode === 'full' && fetched + issues.length > FULL_SYNC_MAX_ISSUES) {
      issues = issues.slice(0, FULL_SYNC_MAX_ISSUES - fetched);
      truncated = true;
    }
    fetched += issues.length;
    fetchedIssues.push(...issues);

    onProgress({
      mode,
      step: 'save',
      since,
      page,
      fetched,
      saved,
      peopleFetched: 0,
      peopleTotal: 0,
    });
    await upsertStoredJiraIssues(connectionId, issues);
    saved += issues.length;
    onPageSaved?.();
    onProgress({
      mode,
      step: 'save',
      since,
      page,
      fetched,
      saved,
      peopleFetched: 0,
      peopleTotal: 0,
    });

    if (mode === 'full' && fetched >= FULL_SYNC_MAX_ISSUES) {
      truncated = truncated || !payload.isLast;
      break;
    }
    if (payload.isLast || !payload.nextPageToken) break;
    nextPageToken = payload.nextPageToken;
  }

  onProgress({
    mode,
    step: 'people',
    since,
    page,
    fetched,
    saved,
    peopleFetched: 0,
    peopleTotal: 0,
  });
  let peopleFetched = 0;
  let peopleTotal = 0;
  await syncJiraPeople({
    connectionId,
    approved,
    mode,
    fetchedIssues,
    onProgress: (peopleProgress) => {
      peopleFetched = peopleProgress.peopleFetched;
      peopleTotal = peopleProgress.peopleTotal;
      onProgress({
        mode,
        step: 'people',
        since,
        page,
        fetched,
        saved,
        peopleFetched,
        peopleTotal,
      });
      onPageSaved?.();
    },
  });

  onProgress({
    mode,
    step: 'write-mark',
    since,
    page,
    fetched,
    saved,
    peopleFetched,
    peopleTotal,
  });
  const issueCount = await countStoredJiraIssues(connectionId);
  return writeJiraSyncMeta(connectionId, {
    syncedAt: new Date().toISOString(),
    truncated: mode === 'full' ? truncated : (previous?.truncated ?? false),
    issueCount,
    peopleSchema: PEOPLE_SCHEMA,
  });
}
