import {
  GitLabBranch,
  GitLabMergeRequest,
  GitLabPipeline,
  GitLabProject,
  GitLabUser,
  JiraIssue,
  JiraUser,
  SlackChannel,
  SlackMessage,
  SlackUser,
  SourceUser,
  isServiceAccount,
} from '@tacker/shared';

const DB_NAME = 'tacker-local';
const DB_VERSION = 4;
const ISSUES_STORE = 'jiraIssues';
const META_STORE = 'syncMeta';
const SOURCE_USERS_STORE = 'sourceUsers';
const GITLAB_PROJECTS_STORE = 'gitlabProjects';
const GITLAB_BRANCHES_STORE = 'gitlabBranches';
const GITLAB_MRS_STORE = 'gitlabMergeRequests';
const GITLAB_PIPELINES_STORE = 'gitlabPipelines';
const SLACK_CHANNELS_STORE = 'slackChannels';
const SLACK_MESSAGES_STORE = 'slackMessages';

export interface StoredJiraIssue extends JiraIssue {
  storageKey: string;
  connectionId: string;
  storedAt: string;
}

export interface JiraSyncMeta {
  connectionId: string;
  syncedAt: string;
  truncated: boolean;
  issueCount: number;
  peopleSchema?: number;
}

export interface StoredSourceUser extends SourceUser {
  storageKey: string;
  storedAt: string;
}

export interface StoredGitLabProject extends GitLabProject {
  storageKey: string;
  connectionId: string;
  storedAt: string;
}

export interface StoredGitLabBranch extends GitLabBranch {
  storageKey: string;
  connectionId: string;
  storedAt: string;
}

export interface StoredGitLabMergeRequest extends GitLabMergeRequest {
  storageKey: string;
  connectionId: string;
  storedAt: string;
}

export interface StoredGitLabPipeline extends GitLabPipeline {
  storageKey: string;
  connectionId: string;
  storedAt: string;
}

export interface GitLabSyncMeta {
  connectionId: string;
  syncedAt: string;
  truncated: boolean;
  projectCount: number;
  branchCount: number;
  mergeRequestCount: number;
  pipelineCount: number;
}

export interface StoredSlackChannel extends SlackChannel {
  storageKey: string;
  connectionId: string;
  storedAt: string;
}

export interface StoredSlackMessage extends SlackMessage {
  storageKey: string;
  connectionId: string;
  storedAt: string;
}

export interface SlackSyncMeta {
  connectionId: string;
  syncedAt: string;
  truncated: boolean;
  channelCount: number;
  messageCount: number;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(ISSUES_STORE)) {
        const store = db.createObjectStore(ISSUES_STORE, { keyPath: 'storageKey' });
        store.createIndex('connectionId', 'connectionId', { unique: false });
      }
      if (!db.objectStoreNames.contains(META_STORE)) {
        db.createObjectStore(META_STORE, { keyPath: 'connectionId' });
      }
      if (!db.objectStoreNames.contains(SOURCE_USERS_STORE)) {
        const store = db.createObjectStore(SOURCE_USERS_STORE, { keyPath: 'storageKey' });
        store.createIndex('connectionId', 'connectionId', { unique: false });
      }
      for (const name of [
        GITLAB_PROJECTS_STORE,
        GITLAB_BRANCHES_STORE,
        GITLAB_MRS_STORE,
        GITLAB_PIPELINES_STORE,
        SLACK_CHANNELS_STORE,
        SLACK_MESSAGES_STORE,
      ]) {
        if (!db.objectStoreNames.contains(name)) {
          const store = db.createObjectStore(name, { keyPath: 'storageKey' });
          store.createIndex('connectionId', 'connectionId', { unique: false });
        }
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB open failed'));
  });
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
  });
}

function legacyJiraUser(value: unknown): unknown {
  if (typeof value === 'string' && value.trim()) {
    const displayName = value.trim();
    return {
      accountId: `legacy:${displayName}`,
      displayName,
      emailAddress: null,
      username: null,
      avatarUrl: null,
      profileUrl: null,
      timeZone: null,
      locale: null,
      active: null,
      accountType: null,
      groups: [],
      applicationRoles: [],
    } satisfies JiraUser;
  }
  return value ?? null;
}

function normalizeStoredIssue(row: Record<string, unknown>): unknown {
  return {
    ...row,
    assignee: legacyJiraUser(row.assignee),
    reporter: row.reporter === undefined ? null : legacyJiraUser(row.reporter),
  };
}

export function sourceUserStorageKey(
  connectionId: string,
  kind: SourceUser['kind'],
  externalId: string,
): string {
  return `${connectionId}:${kind}:${externalId}`;
}

export function gitlabUserToSourceUser(connectionId: string, user: GitLabUser): SourceUser {
  return {
    kind: 'gitlab',
    connectionId,
    externalId: user.id,
    displayName: user.displayName,
    username: user.username,
    email: user.email,
    avatarUrl: user.avatarUrl,
    profileUrl: user.profileUrl,
    timeZone: null,
    locale: null,
    active: user.state ? user.state === 'active' : null,
    accountType: null,
    groups: [],
    applicationRoles: [],
  };
}

export function slackUserToSourceUser(connectionId: string, user: SlackUser): SourceUser {
  return {
    kind: 'slack',
    connectionId,
    externalId: user.id,
    displayName: user.displayName,
    username: user.username,
    email: user.email,
    avatarUrl: user.avatarUrl,
    profileUrl: user.profileUrl,
    timeZone: user.timeZone,
    locale: user.locale,
    active: user.active,
    accountType: user.accountType,
    groups: [],
    applicationRoles: [],
  };
}

export function jiraUserToSourceUser(connectionId: string, user: JiraUser): SourceUser {
  return {
    kind: 'jira',
    connectionId,
    externalId: user.accountId,
    displayName: user.displayName,
    username: user.username,
    email: user.emailAddress,
    avatarUrl: user.avatarUrl,
    profileUrl: user.profileUrl,
    timeZone: user.timeZone,
    locale: user.locale,
    active: user.active,
    accountType: user.accountType,
    groups: user.groups,
    applicationRoles: user.applicationRoles,
  };
}

export async function readStoredJiraIssues(connectionId?: string): Promise<StoredJiraIssue[]> {
  const db = await openDb();
  try {
    const tx = db.transaction(ISSUES_STORE, 'readonly');
    const store = tx.objectStore(ISSUES_STORE);
    const rows = connectionId
      ? await requestToPromise(store.index('connectionId').getAll(connectionId))
      : await requestToPromise(store.getAll());
    await transactionDone(tx);
    return rows
      .map((row) => {
        const parsed = JiraIssue.safeParse(normalizeStoredIssue(row as Record<string, unknown>));
        if (!parsed.success) return null;
        return {
          ...parsed.data,
          storageKey: String(row.storageKey),
          connectionId: String(row.connectionId),
          storedAt: String(row.storedAt),
        } satisfies StoredJiraIssue;
      })
      .filter((row): row is StoredJiraIssue => row !== null)
      .sort((left, right) => (right.updatedAt ?? '').localeCompare(left.updatedAt ?? ''));
  } finally {
    db.close();
  }
}

export async function readJiraSyncMeta(connectionId: string): Promise<JiraSyncMeta | null> {
  const db = await openDb();
  try {
    const tx = db.transaction(META_STORE, 'readonly');
    const row = await requestToPromise(tx.objectStore(META_STORE).get(connectionId));
    await transactionDone(tx);
    if (!row) return null;
    return row as JiraSyncMeta;
  } finally {
    db.close();
  }
}

export async function upsertStoredJiraIssues(
  connectionId: string,
  issues: JiraIssue[],
): Promise<number> {
  const db = await openDb();
  const storedAt = new Date().toISOString();
  try {
    const tx = db.transaction(ISSUES_STORE, 'readwrite');
    const issueStore = tx.objectStore(ISSUES_STORE);
    for (const issue of issues) {
      const row: StoredJiraIssue = {
        ...issue,
        storageKey: `${connectionId}:${issue.id}`,
        connectionId,
        storedAt,
      };
      issueStore.put(row);
    }
    const issueCount = await requestToPromise(issueStore.index('connectionId').count(connectionId));
    await transactionDone(tx);
    return issueCount;
  } finally {
    db.close();
  }
}

export async function countStoredJiraIssues(connectionId: string): Promise<number> {
  const db = await openDb();
  try {
    const tx = db.transaction(ISSUES_STORE, 'readonly');
    const issueCount = await requestToPromise(
      tx.objectStore(ISSUES_STORE).index('connectionId').count(connectionId),
    );
    await transactionDone(tx);
    return issueCount;
  } finally {
    db.close();
  }
}

export async function writeJiraSyncMeta(
  connectionId: string,
  meta: Omit<JiraSyncMeta, 'connectionId'>,
): Promise<JiraSyncMeta> {
  const db = await openDb();
  const row: JiraSyncMeta = { connectionId, ...meta };
  try {
    const tx = db.transaction(META_STORE, 'readwrite');
    tx.objectStore(META_STORE).put(row);
    await transactionDone(tx);
    return row;
  } finally {
    db.close();
  }
}

export async function readStoredSourceUsers(connectionId?: string): Promise<StoredSourceUser[]> {
  const db = await openDb();
  try {
    const tx = db.transaction(SOURCE_USERS_STORE, 'readonly');
    const store = tx.objectStore(SOURCE_USERS_STORE);
    const rows = connectionId
      ? await requestToPromise(store.index('connectionId').getAll(connectionId))
      : await requestToPromise(store.getAll());
    await transactionDone(tx);
    return rows
      .map((row) => {
        const parsed = SourceUser.safeParse(row);
        if (!parsed.success) return null;
        if (parsed.data.externalId.startsWith('legacy:')) return null;
        if (isServiceAccount(parsed.data)) return null;
        return {
          ...parsed.data,
          storageKey: String(row.storageKey),
          storedAt: String(row.storedAt),
        } satisfies StoredSourceUser;
      })
      .filter((row): row is StoredSourceUser => row !== null);
  } finally {
    db.close();
  }
}

export async function upsertStoredSourceUsers(users: SourceUser[]): Promise<void> {
  const kept = users.filter((user) => !isServiceAccount(user));
  if (kept.length === 0) return;
  const db = await openDb();
  const storedAt = new Date().toISOString();
  try {
    const tx = db.transaction(SOURCE_USERS_STORE, 'readwrite');
    const store = tx.objectStore(SOURCE_USERS_STORE);
    for (const user of kept) {
      const row: StoredSourceUser = {
        ...user,
        storageKey: sourceUserStorageKey(user.connectionId, user.kind, user.externalId),
        storedAt,
      };
      store.put(row);
    }
    await transactionDone(tx);
  } finally {
    db.close();
  }
}

export async function deleteJunkSourceUsers(): Promise<void> {
  const db = await openDb();
  try {
    const tx = db.transaction(SOURCE_USERS_STORE, 'readwrite');
    const store = tx.objectStore(SOURCE_USERS_STORE);
    const rows = await requestToPromise(store.getAll());
    for (const row of rows) {
      const parsed = SourceUser.safeParse(row);
      if (
        !parsed.success ||
        isServiceAccount(parsed.data) ||
        parsed.data.externalId.startsWith('legacy:')
      ) {
        store.delete(String(row.storageKey ?? ''));
      }
    }
    await transactionDone(tx);
  } finally {
    db.close();
  }
}

export async function deleteLegacySourceUsers(): Promise<void> {
  const db = await openDb();
  try {
    const tx = db.transaction(SOURCE_USERS_STORE, 'readwrite');
    const store = tx.objectStore(SOURCE_USERS_STORE);
    const keys = await requestToPromise(store.getAllKeys());
    for (const key of keys) {
      if (String(key).includes(':legacy:')) store.delete(key);
    }
    await transactionDone(tx);
  } finally {
    db.close();
  }
}

async function readStoreByConnection<T>(
  storeName: string,
  connectionId: string | undefined,
  parse: (row: Record<string, unknown>) => T | null,
  compare?: (left: T, right: T) => number,
): Promise<T[]> {
  const db = await openDb();
  try {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const rows = connectionId
      ? await requestToPromise(store.index('connectionId').getAll(connectionId))
      : await requestToPromise(store.getAll());
    await transactionDone(tx);
    const parsed = rows
      .map((row) => parse(row as Record<string, unknown>))
      .filter((row): row is T => row !== null);
    return compare ? parsed.sort(compare) : parsed;
  } finally {
    db.close();
  }
}

async function upsertStoreRows(
  storeName: string,
  rows: Array<Record<string, unknown>>,
): Promise<void> {
  if (rows.length === 0) return;
  const db = await openDb();
  try {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    for (const row of rows) store.put(row);
    await transactionDone(tx);
  } finally {
    db.close();
  }
}

async function countStoreByConnection(storeName: string, connectionId: string): Promise<number> {
  const db = await openDb();
  try {
    const tx = db.transaction(storeName, 'readonly');
    const count = await requestToPromise(
      tx.objectStore(storeName).index('connectionId').count(connectionId),
    );
    await transactionDone(tx);
    return count;
  } finally {
    db.close();
  }
}

function storedMeta<T>(row: Record<string, unknown>, data: T) {
  return {
    ...data,
    storageKey: String(row.storageKey),
    connectionId: String(row.connectionId),
    storedAt: String(row.storedAt),
  };
}

export async function readStoredGitLabProjects(
  connectionId?: string,
): Promise<StoredGitLabProject[]> {
  return readStoreByConnection(
    GITLAB_PROJECTS_STORE,
    connectionId,
    (row) => {
      const parsed = GitLabProject.safeParse(row);
      return parsed.success ? storedMeta(row, parsed.data) : null;
    },
    (left, right) => (right.lastActivityAt ?? '').localeCompare(left.lastActivityAt ?? ''),
  );
}

export async function readStoredGitLabBranches(
  connectionId?: string,
): Promise<StoredGitLabBranch[]> {
  return readStoreByConnection(
    GITLAB_BRANCHES_STORE,
    connectionId,
    (row) => {
      const parsed = GitLabBranch.safeParse(row);
      return parsed.success ? storedMeta(row, parsed.data) : null;
    },
    (left, right) => (right.committedAt ?? '').localeCompare(left.committedAt ?? ''),
  );
}

export async function readStoredGitLabMergeRequests(
  connectionId?: string,
): Promise<StoredGitLabMergeRequest[]> {
  return readStoreByConnection(
    GITLAB_MRS_STORE,
    connectionId,
    (row) => {
      const parsed = GitLabMergeRequest.safeParse(row);
      return parsed.success ? storedMeta(row, parsed.data) : null;
    },
    (left, right) => (right.updatedAt ?? '').localeCompare(left.updatedAt ?? ''),
  );
}

export async function readStoredGitLabPipelines(
  connectionId?: string,
): Promise<StoredGitLabPipeline[]> {
  return readStoreByConnection(
    GITLAB_PIPELINES_STORE,
    connectionId,
    (row) => {
      const parsed = GitLabPipeline.safeParse(row);
      return parsed.success ? storedMeta(row, parsed.data) : null;
    },
    (left, right) => (right.updatedAt ?? '').localeCompare(left.updatedAt ?? ''),
  );
}

export async function upsertStoredGitLabProjects(
  connectionId: string,
  projects: GitLabProject[],
): Promise<void> {
  const storedAt = new Date().toISOString();
  await upsertStoreRows(
    GITLAB_PROJECTS_STORE,
    projects.map((project) => ({
      ...project,
      storageKey: `${connectionId}:${project.id}`,
      connectionId,
      storedAt,
    })),
  );
}

export async function upsertStoredGitLabBranches(
  connectionId: string,
  branches: GitLabBranch[],
): Promise<void> {
  const storedAt = new Date().toISOString();
  await upsertStoreRows(
    GITLAB_BRANCHES_STORE,
    branches.map((branch) => ({
      ...branch,
      storageKey: `${connectionId}:${branch.projectId}:${branch.name}`,
      connectionId,
      storedAt,
    })),
  );
}

export async function upsertStoredGitLabMergeRequests(
  connectionId: string,
  mergeRequests: GitLabMergeRequest[],
): Promise<void> {
  const storedAt = new Date().toISOString();
  await upsertStoreRows(
    GITLAB_MRS_STORE,
    mergeRequests.map((mergeRequest) => ({
      ...mergeRequest,
      storageKey: `${connectionId}:${mergeRequest.id}`,
      connectionId,
      storedAt,
    })),
  );
}

export async function upsertStoredGitLabPipelines(
  connectionId: string,
  pipelines: GitLabPipeline[],
): Promise<void> {
  const storedAt = new Date().toISOString();
  await upsertStoreRows(
    GITLAB_PIPELINES_STORE,
    pipelines.map((pipeline) => ({
      ...pipeline,
      storageKey: `${connectionId}:${pipeline.id}`,
      connectionId,
      storedAt,
    })),
  );
}

export async function countStoredGitLabProjects(connectionId: string): Promise<number> {
  return countStoreByConnection(GITLAB_PROJECTS_STORE, connectionId);
}

export async function countStoredGitLabBranches(connectionId: string): Promise<number> {
  return countStoreByConnection(GITLAB_BRANCHES_STORE, connectionId);
}

export async function countStoredGitLabMergeRequests(connectionId: string): Promise<number> {
  return countStoreByConnection(GITLAB_MRS_STORE, connectionId);
}

export async function countStoredGitLabPipelines(connectionId: string): Promise<number> {
  return countStoreByConnection(GITLAB_PIPELINES_STORE, connectionId);
}

export async function readGitLabSyncMeta(connectionId: string): Promise<GitLabSyncMeta | null> {
  const db = await openDb();
  try {
    const tx = db.transaction(META_STORE, 'readonly');
    const row = await requestToPromise(tx.objectStore(META_STORE).get(connectionId));
    await transactionDone(tx);
    if (!row) return null;
    return row as GitLabSyncMeta;
  } finally {
    db.close();
  }
}

export async function writeGitLabSyncMeta(
  connectionId: string,
  meta: Omit<GitLabSyncMeta, 'connectionId'>,
): Promise<GitLabSyncMeta> {
  const db = await openDb();
  const row: GitLabSyncMeta = { connectionId, ...meta };
  try {
    const tx = db.transaction(META_STORE, 'readwrite');
    tx.objectStore(META_STORE).put(row);
    await transactionDone(tx);
    return row;
  } finally {
    db.close();
  }
}

export async function readStoredSlackChannels(
  connectionId?: string,
): Promise<StoredSlackChannel[]> {
  return readStoreByConnection(
    SLACK_CHANNELS_STORE,
    connectionId,
    (row) => {
      const parsed = SlackChannel.safeParse(row);
      return parsed.success ? storedMeta(row, parsed.data) : null;
    },
    (left, right) => left.name.localeCompare(right.name),
  );
}

export async function readStoredSlackMessages(
  connectionId?: string,
): Promise<StoredSlackMessage[]> {
  return readStoreByConnection(
    SLACK_MESSAGES_STORE,
    connectionId,
    (row) => {
      const parsed = SlackMessage.safeParse(row);
      return parsed.success ? storedMeta(row, parsed.data) : null;
    },
    (left, right) => (right.updatedAt ?? '').localeCompare(left.updatedAt ?? ''),
  );
}

export async function upsertStoredSlackChannels(
  connectionId: string,
  channels: SlackChannel[],
): Promise<void> {
  const storedAt = new Date().toISOString();
  await upsertStoreRows(
    SLACK_CHANNELS_STORE,
    channels.map((channel) => ({
      ...channel,
      storageKey: `${connectionId}:${channel.id}`,
      connectionId,
      storedAt,
    })),
  );
}

export async function upsertStoredSlackMessages(
  connectionId: string,
  messages: SlackMessage[],
): Promise<void> {
  const storedAt = new Date().toISOString();
  await upsertStoreRows(
    SLACK_MESSAGES_STORE,
    messages.map((message) => ({
      ...message,
      storageKey: `${connectionId}:${message.id}`,
      connectionId,
      storedAt,
    })),
  );
}

export async function countStoredSlackChannels(connectionId: string): Promise<number> {
  return countStoreByConnection(SLACK_CHANNELS_STORE, connectionId);
}

export async function countStoredSlackMessages(connectionId: string): Promise<number> {
  return countStoreByConnection(SLACK_MESSAGES_STORE, connectionId);
}

export async function readSlackSyncMeta(connectionId: string): Promise<SlackSyncMeta | null> {
  const db = await openDb();
  try {
    const tx = db.transaction(META_STORE, 'readonly');
    const row = await requestToPromise(tx.objectStore(META_STORE).get(connectionId));
    await transactionDone(tx);
    if (!row) return null;
    return row as SlackSyncMeta;
  } finally {
    db.close();
  }
}

export async function writeSlackSyncMeta(
  connectionId: string,
  meta: Omit<SlackSyncMeta, 'connectionId'>,
): Promise<SlackSyncMeta> {
  const db = await openDb();
  const row: SlackSyncMeta = { connectionId, ...meta };
  try {
    const tx = db.transaction(META_STORE, 'readwrite');
    tx.objectStore(META_STORE).put(row);
    await transactionDone(tx);
    return row;
  } finally {
    db.close();
  }
}

async function deleteStoreByConnection(
  tx: IDBTransaction,
  storeName: string,
  connectionId: string,
): Promise<void> {
  const store = tx.objectStore(storeName);
  const keys = await requestToPromise(store.index('connectionId').getAllKeys(connectionId));
  for (const key of keys) store.delete(key);
}

export async function clearStoredJiraIssues(connectionId: string): Promise<void> {
  await clearStoredConnectionData(connectionId);
}

export async function clearStoredConnectionData(connectionId: string): Promise<void> {
  const db = await openDb();
  try {
    const tx = db.transaction(
      [
        ISSUES_STORE,
        META_STORE,
        SOURCE_USERS_STORE,
        GITLAB_PROJECTS_STORE,
        GITLAB_BRANCHES_STORE,
        GITLAB_MRS_STORE,
        GITLAB_PIPELINES_STORE,
        SLACK_CHANNELS_STORE,
        SLACK_MESSAGES_STORE,
      ],
      'readwrite',
    );
    await deleteStoreByConnection(tx, ISSUES_STORE, connectionId);
    tx.objectStore(META_STORE).delete(connectionId);
    await deleteStoreByConnection(tx, SOURCE_USERS_STORE, connectionId);
    await deleteStoreByConnection(tx, GITLAB_PROJECTS_STORE, connectionId);
    await deleteStoreByConnection(tx, GITLAB_BRANCHES_STORE, connectionId);
    await deleteStoreByConnection(tx, GITLAB_MRS_STORE, connectionId);
    await deleteStoreByConnection(tx, GITLAB_PIPELINES_STORE, connectionId);
    await deleteStoreByConnection(tx, SLACK_CHANNELS_STORE, connectionId);
    await deleteStoreByConnection(tx, SLACK_MESSAGES_STORE, connectionId);
    await transactionDone(tx);
  } finally {
    db.close();
  }
}
