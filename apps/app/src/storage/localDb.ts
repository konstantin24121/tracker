import { JiraIssue, JiraUser, SourceUser } from '@tacker/shared';

const DB_NAME = 'tacker-local';
const DB_VERSION = 2;
const ISSUES_STORE = 'jiraIssues';
const META_STORE = 'syncMeta';
const SOURCE_USERS_STORE = 'sourceUsers';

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
  if (users.length === 0) return;
  const db = await openDb();
  const storedAt = new Date().toISOString();
  try {
    const tx = db.transaction(SOURCE_USERS_STORE, 'readwrite');
    const store = tx.objectStore(SOURCE_USERS_STORE);
    for (const user of users) {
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

export async function clearStoredJiraIssues(connectionId: string): Promise<void> {
  const db = await openDb();
  try {
    const tx = db.transaction([ISSUES_STORE, META_STORE, SOURCE_USERS_STORE], 'readwrite');
    const issueStore = tx.objectStore(ISSUES_STORE);
    const existing = await requestToPromise(
      issueStore.index('connectionId').getAllKeys(connectionId),
    );
    for (const key of existing) issueStore.delete(key);
    tx.objectStore(META_STORE).delete(connectionId);
    const userStore = tx.objectStore(SOURCE_USERS_STORE);
    const userKeys = await requestToPromise(
      userStore.index('connectionId').getAllKeys(connectionId),
    );
    for (const key of userKeys) userStore.delete(key);
    await transactionDone(tx);
  } finally {
    db.close();
  }
}
