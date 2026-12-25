import type { Person, SourceUser } from '@tacker/shared';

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

/** Склеивает учётки источников в людей: сначала по email, затем по нику без конфликта почты. */
export function matchPeople(users: SourceUser[]): Person[] {
  if (users.length === 0) return [];
  const parent = users.map((_, index) => index);

  const byEmail = new Map<string, number[]>();
  const byNick = new Map<string, number[]>();
  users.forEach((user, index) => {
    const email = normalizeEmail(user.email);
    if (email) {
      const list = byEmail.get(email) ?? [];
      list.push(index);
      byEmail.set(email, list);
    }
    const nick = normalizeNick(user.username);
    if (nick) {
      const list = byNick.get(nick) ?? [];
      list.push(index);
      byNick.set(nick, list);
    }
  });

  for (const indexes of byEmail.values()) {
    for (let i = 1; i < indexes.length; i += 1) union(parent, indexes[0]!, indexes[i]!);
  }

  for (const indexes of byNick.values()) {
    for (let i = 0; i < indexes.length; i += 1) {
      for (let j = i + 1; j < indexes.length; j += 1) {
        if (
          !emailsConflict(
            componentEmails(users, parent, indexes[i]!),
            componentEmails(users, parent, indexes[j]!),
          )
        ) {
          union(parent, indexes[i]!, indexes[j]!);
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

  return [...groups.values()]
    .map(toPerson)
    .sort((left, right) => left.displayName.localeCompare(right.displayName));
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
