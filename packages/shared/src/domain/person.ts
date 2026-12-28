import { z } from 'zod';
import { SourceKind } from './source.js';

/**
 * Учётка человека во внешнем источнике.
 * Это не пользователь входа в Tacker: запись живёт в локальной базе браузера.
 */
export const SourceUser = z.object({
  kind: SourceKind,
  connectionId: z.string(),
  externalId: z.string(),
  displayName: z.string(),
  username: z.string().nullable(),
  email: z.string().nullable(),
  avatarUrl: z.string().nullable(),
  profileUrl: z.string().nullable(),
  timeZone: z.string().nullable(),
  locale: z.string().nullable(),
  active: z.boolean().nullable(),
  accountType: z.string().nullable(),
  groups: z.array(z.string()),
  applicationRoles: z.array(z.string()),
});
export type SourceUser = z.infer<typeof SourceUser>;

/** Локальная карточка человека, собранная из учёток источников по email, нику и хэндлу. */
export const Person = z.object({
  id: z.string(),
  displayName: z.string(),
  emails: z.array(z.string()),
  usernames: z.array(z.string()),
  avatarUrl: z.string().nullable(),
  identities: z.array(SourceUser),
});
export type Person = z.infer<typeof Person>;

/** Служебные учётки, удалённые пользователи Jira, боты GitLab и боты Slack в каталог людей не входят. */
export function isServiceAccount(user: {
  username?: string | null;
  displayName: string;
  accountType?: string | null;
}): boolean {
  if (user.accountType === 'app' || user.accountType === 'bot') return true;
  const displayName = user.displayName.trim();
  if (displayName === '****') return true;
  if (/^former user$/i.test(displayName)) return true;
  if (/^slackbot$/i.test(displayName) || /^slackbot$/i.test(user.username ?? '')) return true;
  return /_bot_/i.test(user.username ?? '');
}
