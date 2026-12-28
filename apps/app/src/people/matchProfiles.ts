import type { Person, SourceUser, UserMatchAccounts, UserMatchProfile } from '@tacker/shared';
import { profileForPerson } from './matchPeople.js';

export function accountsFromPerson(person: Person): UserMatchAccounts {
  const accounts: UserMatchAccounts = {};
  for (const identity of person.identities) {
    accounts[identity.kind] = identity.externalId;
  }
  return accounts;
}

export function mergeProfiles(
  profiles: UserMatchProfile[],
  next: UserMatchProfile,
): UserMatchProfile[] {
  const emails = new Set(next.email ? [next.email] : []);
  const accountKeys = new Set(
    Object.entries(next.accounts).map(([kind, id]) => `${kind}:${id}`),
  );
  const kept = profiles.filter((profile) => {
    if (profile.email && emails.has(profile.email)) return false;
    return !Object.entries(profile.accounts).some(([kind, id]) => accountKeys.has(`${kind}:${id}`));
  });
  return [...kept, next];
}

export function profileFromPeople(
  left: Person,
  right: Person | null,
  current: UserMatchProfile[],
): UserMatchProfile {
  const existing = profileForPerson(left, current) ?? (right ? profileForPerson(right, current) : null);
  const accounts = {
    ...accountsFromPerson(left),
    ...(right ? accountsFromPerson(right) : {}),
  };
  return {
    email: left.emails[0] ?? right?.emails[0] ?? existing?.email ?? null,
    avatarUrl: existing?.avatarUrl ?? left.avatarUrl ?? right?.avatarUrl ?? null,
    accounts,
  };
}

export function unmatchedServicePeople(people: Person[], selected: Person | null): Person[] {
  const selectedKinds = new Set(selected?.identities.map((identity) => identity.kind) ?? []);
  return people.filter((person) => {
    const kinds = new Set(person.identities.map((identity) => identity.kind));
    if (kinds.size !== 1) return false;
    if (!selected) return true;
    if (person.id === selected.id) return false;
    return ![...kinds].some((kind) => selectedKinds.has(kind));
  });
}

export function identityAccountLabel(identity: SourceUser): string {
  return identity.username ? `@${identity.username}` : identity.displayName;
}
