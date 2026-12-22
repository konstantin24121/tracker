import { z } from 'zod';
import { User } from './user.js';

export const MeResponse = z.object({ user: User });
export type MeResponse = z.infer<typeof MeResponse>;

export const GoogleStartQuery = z.object({
  /** Относительный путь внутри приложения, куда вернуть пользователя после входа. */
  returnTo: z.string().optional(),
});
export type GoogleStartQuery = z.infer<typeof GoogleStartQuery>;

/** Коды ошибок входа: передаются во фронтенд через `?authError=` после редиректа. */
export const AuthErrorCode = z.enum([
  'oauth_denied',
  'oauth_state_mismatch',
  'oauth_exchange_failed',
  'email_not_verified',
  'email_domain_not_allowed',
  'oauth_not_configured',
]);
export type AuthErrorCode = z.infer<typeof AuthErrorCode>;
