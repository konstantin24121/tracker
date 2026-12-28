import {
  isServiceAccount,
  type Person,
  type SourceUser,
  type UserMatchAccounts,
  type UserMatchProfile,
} from '@tacker/shared';

export { isServiceAccount };

export function sourceUserIdentityKey(
  user: Pick<SourceUser, 'kind' | 'connectionId' | 'externalId'>,
) {
  return `${user.kind}:${user.connectionId}:${user.externalId}`;
}

export function normalizeEmail(value: string | null | undefined): string | null {
  if (!value) return null;
  const email = value.trim().toLowerCase();
  return email.includes('@') ? email : null;
}

export function normalizeNick(value: string | null | undefined): string | null {
  if (!value) return null;
  const nick = value.trim().toLowerCase().replace(/^@+/, '');
  return nick.length >= 2 ? nick : null;
}

/** Хэндл без пробелов: ник или отображаемое имя вроде `foxen_Kostya`. */
export function normalizeHandle(value: string | null | undefined): string | null {
  const handle = normalizeNick(value);
  if (!handle || /\s/.test(handle)) return null;
  return handle;
}

export function handlePrefix(handle: string): string | null {
  const cut = handle.lastIndexOf('_');
  if (cut < 2) return null;
  const prefix = handle.slice(0, cut);
  const suffix = handle.slice(cut + 1);
  if (prefix.length < 2 || suffix.length < 2) return null;
  return prefix;
}

export function identityHandles(user: Pick<SourceUser, 'username' | 'displayName'>): string[] {
  return [
    ...new Set(
      [normalizeHandle(user.username), normalizeHandle(user.displayName)].filter(
        (value): value is string => Boolean(value),
      ),
    ),
  ];
}

function findRoot(parent: number[], index: number): number {
  let current = index;
  while (parent[current] !== current) {
    parent[current] = parent[parent[current]!]!;
    current = parent[current]!;
  }
  return current;
}

function union(parent: number[], left: number, right: number) {
  const leftRoot = findRoot(parent, left);
  const rightRoot = findRoot(parent, right);
  if (leftRoot !== rightRoot) parent[rightRoot] = leftRoot;
}

function componentEmails(users: SourceUser[], parent: number[], index: number): Set<string> {
  const root = findRoot(parent, index);
  const emails = new Set<string>();
  users.forEach((user, userIndex) => {
    if (findRoot(parent, userIndex) !== root) return;
    const email = normalizeEmail(user.email);
    if (email) emails.add(email);
  });
  return emails;
}

function emailsConflict(left: Set<string>, right: Set<string>): boolean {
  if (left.size === 0 || right.size === 0) return false;
  for (const email of left) {
    if (right.has(email)) return false;
  }
  return true;
}

function pickDisplayName(users: SourceUser[]): string {
  const counts = new Map<string, number>();
  for (const user of users) {
    counts.set(user.displayName, (counts.get(user.displayName) ?? 0) + 1);
  }
  return [...counts.entries()].sort((left, right) => {
    if (right[1] !== left[1]) return right[1] - left[1];
    return right[0].length - left[0].length;
  })[0]![0];
}

function unique(values: Array<string | null>): string[] {
  return [...new Set(values.filter((value): value is string => Boolean(value)))];
}

function toPerson(users: SourceUser[]): Person {
  const identities = [...users].sort((left, right) =>
    sourceUserIdentityKey(left).localeCompare(sourceUserIdentityKey(right)),
  );
  return {
    id: sourceUserIdentityKey(identities[0]!),
    displayName: pickDisplayName(identities),
    emails: unique(identities.map((user) => normalizeEmail(user.email))),
    usernames: unique(identities.map((user) => normalizeNick(user.username))),
    avatarUrl: identities.find((user) => user.avatarUrl)?.avatarUrl ?? null,
    identities,
  };
}

function componentKinds(
  users: SourceUser[],
  parent: number[],
  index: number,
): Set<SourceUser['kind']> {
  const root = findRoot(parent, index);
  const kinds = new Set<SourceUser['kind']>();
  users.forEach((user, userIndex) => {
    if (findRoot(parent, userIndex) === root) kinds.add(user.kind);
  });
  return kinds;
}

function canJoin(
  users: SourceUser[],
  parent: number[],
  left: number,
  right: number,
  options: { crossKindOnly?: boolean } = {},
): boolean {
  if (findRoot(parent, left) === findRoot(parent, right)) return false;
  if (emailsConflict(componentEmails(users, parent, left), componentEmails(users, parent, right))) {
    return false;
  }
  if (!options.crossKindOnly) return true;
  const leftKinds = componentKinds(users, parent, left);
  const rightKinds = componentKinds(users, parent, right);
  for (const kind of leftKinds) {
    if (rightKinds.has(kind)) return false;
  }
  return true;
}

function uniqueHandleIndex(users: SourceUser[]): Map<string, number[]> {
  const byHandle = new Map<string, number[]>();
  users.forEach((user, index) => {
    for (const handle of identityHandles(user)) {
      const list = byHandle.get(handle) ?? [];
      list.push(index);
      byHandle.set(handle, list);
    }
  });
  for (const [handle, indexes] of byHandle) {
    const kinds = new Map<SourceUser['kind'], number>();
    for (const index of indexes) {
      const kind = users[index]!.kind;
      kinds.set(kind, (kinds.get(kind) ?? 0) + 1);
    }
    if ([...kinds.values()].some((count) => count > 1)) byHandle.delete(handle);
  }
  return byHandle;
}

function applyManualMatches(users: SourceUser[], parent: number[], pairs: UserMatchAccounts[]) {
  if (pairs.length === 0) return;
  const byServiceId = new Map<string, number[]>();
  users.forEach((user, index) => {
    const key = `${user.kind}:${user.externalId}`;
    const list = byServiceId.get(key) ?? [];
    list.push(index);
    byServiceId.set(key, list);
  });
  for (const pair of pairs) {
    const members: number[] = [];
    for (const [kind, id] of Object.entries(pair)) {
      if (!id) continue;
      members.push(...(byServiceId.get(`${kind}:${id}`) ?? []));
    }
    for (let i = 1; i < members.length; i += 1) union(parent, members[0]!, members[i]!);
  }
}

export function profileForPerson(
  person: Person,
  profiles: UserMatchProfile[],
): UserMatchProfile | null {
  const emails = new Set(person.emails);
  return (
    profiles.find((profile) => {
      if (profile.email && emails.has(profile.email)) return true;
      return Object.entries(profile.accounts).some(([kind, id]) =>
        person.identities.some((identity) => identity.kind === kind && identity.externalId === id),
      );
    }) ?? null
  );
}

export function personHasManualMatch(
  person: Person,
  users: SourceUser[],
  profiles: UserMatchProfile[],
): boolean {
  const stored = profiles.filter((profile) => Object.keys(profile.accounts).length >= 2);
  if (stored.length === 0) return false;
  const auto = matchPeople(users, []);
  const autoPerson = auto.find((candidate) =>
    person.identities.every((identity) =>
      candidate.identities.some(
        (item) =>
          item.kind === identity.kind &&
          item.connectionId === identity.connectionId &&
          item.externalId === identity.externalId,
      ),
    ),
  );
  if (autoPerson && autoPerson.identities.length >= person.identities.length) return false;
  return stored.some((profile) =>
    Object.entries(profile.accounts).every(([kind, id]) =>
      person.identities.some((identity) => identity.kind === kind && identity.externalId === id),
    ),
  );
}

function applyStoredAvatars(people: Person[], profiles: UserMatchProfile[]): Person[] {
  if (profiles.length === 0) return people;
  return people.map((person) => {
    const profile = profileForPerson(person, profiles);
    if (!profile?.avatarUrl) return person;
    return { ...person, avatarUrl: profile.avatarUrl };
  });
}

/** Склеивает учётки: ручные пары, затем email, уникальный хэндл и префикс `codename_Name` ↔ `codename`. */
export function matchPeople(users: SourceUser[], manual: UserMatchProfile[] = []): Person[] {
  if (users.length === 0) return [];
  const parent = users.map((_, index) => index);
  applyManualMatches(
    users,
    parent,
    manual
      .map((profile) => profile.accounts)
      .filter((accounts) => Object.keys(accounts).length >= 2),
  );

  const byEmail = new Map<string, number[]>();
  users.forEach((user, index) => {
    const email = normalizeEmail(user.email);
    if (email) {
      const list = byEmail.get(email) ?? [];
      list.push(index);
      byEmail.set(email, list);
    }
  });

  for (const indexes of byEmail.values()) {
    for (let i = 1; i < indexes.length; i += 1) union(parent, indexes[0]!, indexes[i]!);
  }

  const byHandle = uniqueHandleIndex(users);
  for (const indexes of byHandle.values()) {
    for (let i = 0; i < indexes.length; i += 1) {
      for (let j = i + 1; j < indexes.length; j += 1) {
        if (canJoin(users, parent, indexes[i]!, indexes[j]!, { crossKindOnly: true })) {
          union(parent, indexes[i]!, indexes[j]!);
        }
      }
    }
  }

  const prefixGroups = new Map<string, number[]>();
  users.forEach((user, index) => {
    const prefixes = new Set<string>();
    for (const handle of identityHandles(user)) {
      prefixes.add(handle);
      const prefix = handlePrefix(handle);
      if (prefix) prefixes.add(prefix);
    }
    for (const prefix of prefixes) {
      const list = prefixGroups.get(prefix) ?? [];
      list.push(index);
      prefixGroups.set(prefix, list);
    }
  });

  for (const indexes of prefixGroups.values()) {
    const unique = [...new Set(indexes)];
    const kinds = new Map<SourceUser['kind'], Set<number>>();
    for (const index of unique) {
      const kind = users[index]!.kind;
      const roots = kinds.get(kind) ?? new Set<number>();
      roots.add(findRoot(parent, index));
      kinds.set(kind, roots);
    }
    if ([...kinds.values()].some((roots) => roots.size > 1)) continue;
    if (kinds.size < 2) continue;
    for (let i = 0; i < unique.length; i += 1) {
      for (let j = i + 1; j < unique.length; j += 1) {
        if (canJoin(users, parent, unique[i]!, unique[j]!, { crossKindOnly: true })) {
          union(parent, unique[i]!, unique[j]!);
        }
      }
    }
  }

  const groups = new Map<number, SourceUser[]>();
  users.forEach((user, index) => {
    const root = findRoot(parent, index);
    const list = groups.get(root) ?? [];
    list.push(user);
    groups.set(root, list);
  });

  return applyStoredAvatars([...groups.values()].map(toPerson), manual).sort((left, right) =>
    left.displayName.localeCompare(right.displayName),
  );
}

export function indexPeopleByIdentity(people: Person[]): Map<string, Person> {
  const index = new Map<string, Person>();
  for (const person of people) {
    for (const identity of person.identities) {
      index.set(sourceUserIdentityKey(identity), person);
    }
  }
  return index;
}

export function personFromGitLabUser(
  connectionId: string,
  user: {
    id: string;
    username: string;
    displayName: string;
    email: string | null;
    avatarUrl: string | null;
    profileUrl: string | null;
    state: string | null;
  },
  directory: Map<string, Person>,
): Person {
  const identity: SourceUser = {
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
  return (
    directory.get(sourceUserIdentityKey(identity)) ?? {
      id: sourceUserIdentityKey(identity),
      displayName: identity.displayName,
      emails: unique([normalizeEmail(identity.email)]),
      usernames: unique([normalizeNick(identity.username)]),
      avatarUrl: identity.avatarUrl,
      identities: [identity],
    }
  );
}

export function personFromSlackUser(
  connectionId: string,
  user: {
    id: string;
    username: string;
    displayName: string;
    email: string | null;
    avatarUrl: string | null;
    profileUrl: string | null;
    timeZone: string | null;
    locale: string | null;
    active: boolean | null;
    accountType: string | null;
  },
  directory: Map<string, Person>,
): Person {
  const identity: SourceUser = {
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
  return (
    directory.get(sourceUserIdentityKey(identity)) ?? {
      id: sourceUserIdentityKey(identity),
      displayName: identity.displayName,
      emails: unique([normalizeEmail(identity.email)]),
      usernames: unique([normalizeNick(identity.username)]),
      avatarUrl: identity.avatarUrl,
      identities: [identity],
    }
  );
}

export function personFromJiraUser(
  connectionId: string,
  user: {
    accountId: string;
    displayName: string;
    emailAddress: string | null;
    username: string | null;
    avatarUrl: string | null;
    profileUrl: string | null;
    timeZone: string | null;
    locale: string | null;
    active: boolean | null;
    accountType: string | null;
    groups: string[];
    applicationRoles: string[];
  },
  directory: Map<string, Person>,
): Person {
  const identity: SourceUser = {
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
  return (
    directory.get(sourceUserIdentityKey(identity)) ?? {
      id: sourceUserIdentityKey(identity),
      displayName: identity.displayName,
      emails: unique([normalizeEmail(identity.email)]),
      usernames: unique([normalizeNick(identity.username)]),
      avatarUrl: identity.avatarUrl,
      identities: [identity],
    }
  );
}
