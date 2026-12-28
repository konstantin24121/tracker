import {
  ApiRoutes,
  GitLabUsersResponse,
  JiraUsersResponse,
  SlackUsersResponse,
  UserMatches,
  type GitLabUser,
  type JiraUser,
  type SlackUser,
  type SourceUser,
  type UserMatchProfile,
} from '@tacker/shared';
import { apiRequest } from '../api/client.js';
import {
  deleteJunkSourceUsers,
  gitlabUserToSourceUser,
  jiraUserToSourceUser,
  slackUserToSourceUser,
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
  slackCount: number;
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

function slackUsersPath(
  connectionId: string,
  options: { approved: boolean; search?: string; nextPageToken?: string },
): string {
  const params = new URLSearchParams();
  if (options.approved) params.set('approved', 'true');
  if (options.search) params.set('search', options.search);
  if (options.nextPageToken) params.set('nextPageToken', options.nextPageToken);
  const query = params.toString();
  const path = ApiRoutes.connections.slackUsers(connectionId);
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

async function pullSlackDirectory(connectionId: string, approved: boolean): Promise<number> {
  let nextPageToken: string | undefined;
  let stored = 0;
  for (;;) {
    const payload = await apiRequest(
      slackUsersPath(connectionId, { approved, nextPageToken }),
      SlackUsersResponse,
    );
    const room = PEOPLE_DIRECTORY_MAX_USERS - stored;
    const users = payload.users
      .filter((user) => !isServiceAccount(user))
      .slice(0, Math.max(0, room));
    await upsertStoredSourceUsers(users.map((user) => slackUserToSourceUser(connectionId, user)));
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

function pickSlackMatch(query: string, users: SlackUser[]): SlackUser | null {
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
  slackConnectionId?: string;
  jiraApproved: boolean;
  gitlabApproved: boolean;
  slackApproved: boolean;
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

    if (identity.kind !== 'gitlab' && options.gitlabConnectionId) {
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

    if (identity.kind !== 'jira' && options.jiraConnectionId) {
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

    if (identity.kind !== 'slack' && options.slackConnectionId) {
      for (const query of queries) {
        if (searches >= SEARCH_LIMIT) break;
        searches += 1;
        const payload = await apiRequest(
          slackUsersPath(options.slackConnectionId, {
            approved: options.slackApproved,
            search: query,
          }),
          SlackUsersResponse,
        );
        const match = pickSlackMatch(query, payload.users);
        if (match) {
          await upsertStoredSourceUsers([slackUserToSourceUser(options.slackConnectionId, match)]);
          break;
        }
      }
    }
  }
}

/** Дочитывает каталоги Jira, GitLab и Slack и ищет пару для учёток без совпадения. */
export async function syncPeopleDirectory(options: {
  jiraConnectionId?: string;
  gitlabConnectionId?: string;
  slackConnectionId?: string;
  jiraApproved?: boolean;
  gitlabApproved?: boolean;
  slackApproved?: boolean;
  onPageSaved?: () => void;
}): Promise<PeopleDirectorySyncResult> {
  await deleteJunkSourceUsers();
  let jiraCount = 0;
  let gitlabCount = 0;
  let slackCount = 0;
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
  if (options.slackConnectionId) {
    slackCount = await pullSlackDirectory(
      options.slackConnectionId,
      Boolean(options.slackApproved),
    );
    options.onPageSaved?.();
  }
  const connectedCount = [
    options.jiraConnectionId,
    options.gitlabConnectionId,
    options.slackConnectionId,
  ].filter(Boolean).length;
  if (connectedCount >= 2) {
    await searchMissingCounterparts({
      jiraConnectionId: options.jiraConnectionId,
      gitlabConnectionId: options.gitlabConnectionId,
      slackConnectionId: options.slackConnectionId,
      jiraApproved: Boolean(options.jiraApproved),
      gitlabApproved: Boolean(options.gitlabApproved),
      slackApproved: Boolean(options.slackApproved),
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
    slackCount,
    matchedCount: people.filter((person) => {
      const kinds = new Set(person.identities.map((identity) => identity.kind));
      return kinds.size >= 2;
    }).length,
  };
}
