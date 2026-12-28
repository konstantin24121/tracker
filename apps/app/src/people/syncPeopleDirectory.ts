import {
  ApiRoutes,
  GitLabUsersResponse,
  JiraUsersResponse,
  UserMatches,
  type GitLabUser,
  type JiraUser,
  type SourceUser,
  type UserMatchProfile,
} from '@tacker/shared';
import { apiRequest } from '../api/client.js';
import {
  deleteJunkSourceUsers,
  gitlabUserToSourceUser,
  jiraUserToSourceUser,
  readStoredSourceUsers,
  upsertStoredSourceUsers,
} from '../storage/localDb.js';
import {
  handlePrefix,
  identityHandles,
  isServiceAccount,
  matchPeople,
  normalizeHandle,
} from './matchPeople.js';

export const PEOPLE_DIRECTORY_MAX_USERS = 500;
const SEARCH_LIMIT = 80;

export interface PeopleDirectorySyncResult {
  jiraCount: number;
  gitlabCount: number;
  matchedCount: number;
}

function jiraUsersPath(
  connectionId: string,
  options: { approved: boolean; query?: string; nextPageToken?: string },
): string {
  const params = new URLSearchParams();
  if (options.approved) params.set('approved', 'true');
  if (options.query) params.set('query', options.query);
  if (options.nextPageToken) params.set('nextPageToken', options.nextPageToken);
  const query = params.toString();
  const path = ApiRoutes.connections.jiraUsers(connectionId);
  return query ? `${path}?${query}` : path;
}

function gitlabUsersPath(
  connectionId: string,
  options: { approved: boolean; search?: string; nextPageToken?: string },
): string {
  const params = new URLSearchParams();
  if (options.approved) params.set('approved', 'true');
  if (options.search) params.set('search', options.search);
  if (options.nextPageToken) params.set('nextPageToken', options.nextPageToken);
  const query = params.toString();
  const path = ApiRoutes.connections.gitlabUsers(connectionId);
  return query ? `${path}?${query}` : path;
}

async function pullJiraDirectory(connectionId: string, approved: boolean): Promise<number> {
  let nextPageToken: string | undefined;
  let stored = 0;
  for (;;) {
    const payload = await apiRequest(
      jiraUsersPath(connectionId, { approved, nextPageToken }),
      JiraUsersResponse,
    );
    const room = PEOPLE_DIRECTORY_MAX_USERS - stored;
    const users = payload.users
      .filter((user) => !isServiceAccount(user))
      .slice(0, Math.max(0, room));
    await upsertStoredSourceUsers(users.map((user) => jiraUserToSourceUser(connectionId, user)));
    stored += users.length;
    if (payload.isLast || !payload.nextPageToken || stored >= PEOPLE_DIRECTORY_MAX_USERS) break;
    nextPageToken = payload.nextPageToken;
  }
  return stored;
}

async function pullGitLabDirectory(connectionId: string, approved: boolean): Promise<number> {
  let nextPageToken: string | undefined;
  let stored = 0;
  for (;;) {
    const payload = await apiRequest(
      gitlabUsersPath(connectionId, { approved, nextPageToken }),
      GitLabUsersResponse,
    );
    const room = PEOPLE_DIRECTORY_MAX_USERS - stored;
    const users = payload.users
      .filter(
        (user) =>
          !isServiceAccount({
            username: user.username,
            displayName: user.displayName,
            accountType: null,
          }),
      )
      .slice(0, Math.max(0, room));
    await upsertStoredSourceUsers(users.map((user) => gitlabUserToSourceUser(connectionId, user)));
    stored += users.length;
    if (payload.isLast || !payload.nextPageToken || stored >= PEOPLE_DIRECTORY_MAX_USERS) break;
    nextPageToken = payload.nextPageToken;
  }
  return stored;
}

function searchQueries(user: SourceUser): string[] {
  const queries = new Set<string>();
  for (const handle of identityHandles(user)) {
    queries.add(handle);
    const prefix = handlePrefix(handle);
    if (prefix) queries.add(prefix);
  }
  return [...queries];
}

function pickJiraMatch(query: string, users: JiraUser[]): JiraUser | null {
  const handle = normalizeHandle(query);
  if (!handle) return null;
  const exact = users.filter(
    (user) =>
      normalizeHandle(user.username) === handle || normalizeHandle(user.displayName) === handle,
  );
  if (exact.length === 1) return exact[0]!;
  const prefixed = users.filter((user) => {
    const handles = identityHandles({ username: user.username, displayName: user.displayName });
    return handles.some((value) => value === handle || handlePrefix(value) === handle);
  });
  if (prefixed.length === 1) return prefixed[0]!;
  return users.length === 1 ? users[0]! : null;
}

function pickGitLabMatch(query: string, users: GitLabUser[]): GitLabUser | null {
  const handle = normalizeHandle(query);
  if (!handle) return null;
  const exact = users.filter(
    (user) =>
      normalizeHandle(user.username) === handle || normalizeHandle(user.displayName) === handle,
  );
  if (exact.length === 1) return exact[0]!;
  const prefixed = users.filter((user) => {
    const handles = identityHandles(user);
    return handles.some((value) => value === handle || handlePrefix(value) === handle);
  });
  if (prefixed.length === 1) return prefixed[0]!;
  return users.length === 1 ? users[0]! : null;
}

async function searchMissingCounterparts(options: {
  jiraConnectionId?: string;
  gitlabConnectionId?: string;
  jiraApproved: boolean;
  gitlabApproved: boolean;
}): Promise<void> {
  const stored = await readStoredSourceUsers();
  let manual: UserMatchProfile[] = [];
  try {
    manual = (await apiRequest(ApiRoutes.auth.userMatches, UserMatches)).matches;
  } catch {
    manual = [];
  }
  const people = matchPeople(stored, manual);
  const unmatched = people.filter((person) => {
    if (person.identities.some((identity) => isServiceAccount(identity))) return false;
    const kinds = new Set(person.identities.map((identity) => identity.kind));
    return kinds.size === 1;
  });

  let searches = 0;
  for (const person of unmatched) {
    if (searches >= SEARCH_LIMIT) break;
    const identity = person.identities[0]!;
    const queries = searchQueries(identity);
    if (queries.length === 0) continue;

    if (identity.kind === 'jira' && options.gitlabConnectionId) {
      for (const query of queries) {
        if (searches >= SEARCH_LIMIT) break;
        searches += 1;
        const payload = await apiRequest(
          gitlabUsersPath(options.gitlabConnectionId, {
            approved: options.gitlabApproved,
            search: query,
          }),
          GitLabUsersResponse,
        );
        const match = pickGitLabMatch(query, payload.users);
        if (match) {
          await upsertStoredSourceUsers([
            gitlabUserToSourceUser(options.gitlabConnectionId, match),
          ]);
          break;
        }
      }
    }

    if (identity.kind === 'gitlab' && options.jiraConnectionId) {
      for (const query of queries) {
        if (searches >= SEARCH_LIMIT) break;
        searches += 1;
        const payload = await apiRequest(
          jiraUsersPath(options.jiraConnectionId, { approved: options.jiraApproved, query }),
          JiraUsersResponse,
        );
        const match = pickJiraMatch(query, payload.users);
        if (match) {
          await upsertStoredSourceUsers([jiraUserToSourceUser(options.jiraConnectionId, match)]);
          break;
        }
      }
    }
  }
}

/** Дочитывает каталоги Jira и GitLab и ищет пару для учёток без совпадения. */
export async function syncPeopleDirectory(options: {
  jiraConnectionId?: string;
  gitlabConnectionId?: string;
  jiraApproved?: boolean;
  gitlabApproved?: boolean;
  onPageSaved?: () => void;
}): Promise<PeopleDirectorySyncResult> {
  await deleteJunkSourceUsers();
  let jiraCount = 0;
  let gitlabCount = 0;
  if (options.jiraConnectionId) {
    jiraCount = await pullJiraDirectory(options.jiraConnectionId, Boolean(options.jiraApproved));
    options.onPageSaved?.();
  }
  if (options.gitlabConnectionId) {
    gitlabCount = await pullGitLabDirectory(
      options.gitlabConnectionId,
      Boolean(options.gitlabApproved),
    );
    options.onPageSaved?.();
  }
  if (options.jiraConnectionId && options.gitlabConnectionId) {
    await searchMissingCounterparts({
      jiraConnectionId: options.jiraConnectionId,
      gitlabConnectionId: options.gitlabConnectionId,
      jiraApproved: Boolean(options.jiraApproved),
      gitlabApproved: Boolean(options.gitlabApproved),
    });
    options.onPageSaved?.();
  }
  let manual: UserMatchProfile[] = [];
  try {
    manual = (await apiRequest(ApiRoutes.auth.userMatches, UserMatches)).matches;
  } catch {
    manual = [];
  }
  const people = matchPeople(await readStoredSourceUsers(), manual);
  return {
    jiraCount,
    gitlabCount,
    matchedCount: people.filter((person) => {
      const kinds = new Set(person.identities.map((identity) => identity.kind));
      return kinds.has('jira') && kinds.has('gitlab');
    }).length,
  };
}
