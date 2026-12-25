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

/** Локальная карточка человека, собранная из учёток источников по email и нику. */
export const Person = z.object({
  id: z.string(),
  displayName: z.string(),
  emails: z.array(z.string()),
  usernames: z.array(z.string()),
  avatarUrl: z.string().nullable(),
  identities: z.array(SourceUser),
});
export type Person = z.infer<typeof Person>;
