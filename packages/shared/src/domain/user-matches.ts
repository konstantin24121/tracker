import { z } from 'zod';
import { SourceKind } from './source.js';

/** Карта id учёток между сервисами. Ключ — `SourceKind`, значение — внешний id. */
export const UserMatchAccounts = z.partialRecord(SourceKind, z.string().min(1));
export type UserMatchAccounts = z.infer<typeof UserMatchAccounts>;

/**
 * Внутренний профиль человека: email, выбранная аватарка и заматченные учётки сервисов.
 */
export const UserMatchProfile = z.object({
  email: z.string().min(1).nullable(),
  avatarUrl: z.string().min(1).nullable(),
  accounts: UserMatchAccounts.refine((ids) => Object.keys(ids).length >= 1, {
    message: 'A profile needs at least one source account',
  }),
});
export type UserMatchProfile = z.infer<typeof UserMatchProfile>;

/** Старая пара матча: только карта id. Читаем для миграции уже сохранённых документов. */
export const UserMatchIds = z
  .partialRecord(SourceKind, z.string().min(1))
  .refine((ids) => Object.keys(ids).length >= 2, {
    message: 'A match needs ids from at least two sources',
  });
export type UserMatchIds = z.infer<typeof UserMatchIds>;

/** Синглтон профилей людей текущего аккаунта. */
export const UserMatches = z.object({
  type: z.literal('users'),
  matches: z.array(UserMatchProfile),
});
export type UserMatches = z.infer<typeof UserMatches>;

export function normalizeUserMatchProfile(raw: unknown): UserMatchProfile | null {
  const profile = UserMatchProfile.safeParse(raw);
  if (profile.success) {
    return {
      ...profile.data,
      email: profile.data.email?.trim().toLowerCase() ?? null,
    };
  }
  const legacy = UserMatchIds.safeParse(raw);
  if (!legacy.success) return null;
  return { email: null, avatarUrl: null, accounts: legacy.data };
}
