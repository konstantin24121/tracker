import { z } from 'zod';

export const ApiErrorCode = z.enum([
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'NOT_FOUND',
  'VALIDATION_FAILED',
  'UPSTREAM_UNAVAILABLE',
  'PERMISSION_REQUIRED',
  'CONNECTION_INVALID',
  'INVALID_CREDENTIALS',
  'OAUTH_NOT_CONFIGURED',
  'AGENT_NOT_CONNECTED',
  'AGENT_LOCKED',
  'PROVIDER_ERROR',
  'ABORTED',
  'INTERNAL',
]);
export type ApiErrorCode = z.infer<typeof ApiErrorCode>;

export const ApiErrorResponse = z.object({
  error: z.object({
    code: ApiErrorCode,
    message: z.string(),
  }),
});
export type ApiErrorResponse = z.infer<typeof ApiErrorResponse>;
