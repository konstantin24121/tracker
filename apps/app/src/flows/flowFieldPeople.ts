import type { FlowEntityRecord, Person, SourceKind } from '@tacker/shared';
import {
  personFromGitLabUser,
  personFromJiraUser,
  personFromSlackUser,
} from '../people/matchPeople.js';

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}

function flag(value: unknown): boolean | null {
  return typeof value === 'boolean' ? value : null;
}

function texts(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function connectionIdFor(record: FlowEntityRecord, source: SourceKind): string | null {
  return record.connections.find((connection) => connection.source === source)?.connectionId ?? null;
}

function personFromJiraValue(
  connectionId: string,
  value: Record<string, unknown>,
  directory: Map<string, Person>,
): Person | null {
  const accountId = text(value.accountId);
  const displayName = text(value.displayName);
  if (!accountId || !displayName) return null;
  return personFromJiraUser(
    connectionId,
    {
      accountId,
      displayName,
      emailAddress: text(value.emailAddress),
      username: text(value.username),
      avatarUrl: text(value.avatarUrl),
      profileUrl: text(value.profileUrl),
      timeZone: text(value.timeZone),
      locale: text(value.locale),
      active: flag(value.active),
      accountType: text(value.accountType),
      groups: texts(value.groups),
      applicationRoles: texts(value.applicationRoles),
    },
    directory,
  );
}

function personFromGitLabValue(
  connectionId: string,
  value: Record<string, unknown>,
  directory: Map<string, Person>,
): Person | null {
  const id = text(value.id);
  const username = text(value.username);
  const displayName = text(value.displayName);
  if (!id || !username || !displayName) return null;
  return personFromGitLabUser(
    connectionId,
    {
      id,
      username,
      displayName,
      email: text(value.email),
      avatarUrl: text(value.avatarUrl),
      profileUrl: text(value.profileUrl),
      state: text(value.state),
    },
    directory,
  );
}

function personFromSlackValue(
  connectionId: string,
  value: Record<string, unknown>,
  directory: Map<string, Person>,
): Person | null {
  const id = text(value.id);
  const username = text(value.username);
  const displayName = text(value.displayName);
  if (!id || !username || !displayName) return null;
  return personFromSlackUser(
    connectionId,
    {
      id,
      username,
      displayName,
      email: text(value.email),
      avatarUrl: text(value.avatarUrl),
      profileUrl: text(value.profileUrl),
      timeZone: text(value.timeZone),
      locale: text(value.locale),
      active: flag(value.active),
      accountType: text(value.accountType),
    },
    directory,
  );
}

function personFromName(value: string, people: Person[]): Person | null {
  const needle = value.trim().toLowerCase();
  if (!needle) return null;
  const matches = people.filter(
    (person) =>
      person.displayName.trim().toLowerCase() === needle ||
      person.usernames.some((username) => username.trim().toLowerCase() === needle),
  );
  return matches.length === 1 ? (matches[0] ?? null) : null;
}

function peopleFromItem(
  value: unknown,
  source: SourceKind,
  connectionId: string | null,
  directory: Map<string, Person>,
  people: Person[],
): Person[] {
  if (typeof value === 'string') {
    const person = personFromName(value, people);
    return person ? [person] : [];
  }
  const record = asRecord(value);
  if (!record || !connectionId) return [];
  const person =
    source === 'jira'
      ? personFromJiraValue(connectionId, record, directory)
      : source === 'gitlab'
        ? personFromGitLabValue(connectionId, record, directory)
        : personFromSlackValue(connectionId, record, directory);
  return person ? [person] : [];
}

/** Находит людей в значении поля: объект учётки, список учёток или одно имя. */
export function peopleFromFlowFieldValue(
  value: unknown,
  source: SourceKind,
  record: FlowEntityRecord,
  directory: Map<string, Person>,
  people: Person[],
): Person[] {
  const connectionId = connectionIdFor(record, source);
  const items = (Array.isArray(value) ? value : [value]).flatMap((item) =>
    Array.isArray(item) ? item : [item],
  );
  const found = items.flatMap((item) =>
    peopleFromItem(item, source, connectionId, directory, people),
  );
  const seen = new Set<string>();
  return found.filter((person) => {
    if (seen.has(person.id)) return false;
    seen.add(person.id);
    return true;
  });
}
