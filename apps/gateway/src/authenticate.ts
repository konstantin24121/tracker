import type { FastifyReply, FastifyRequest } from 'fastify';
import { PublicApiRoutes } from '@tacker/shared';
import {
  ACCESS_TOKEN_COOKIE,
  InternalHeaders,
  sendError,
  verifyAccessToken,
  type AccessTokenClaims,
} from '@tacker/service-kit';

declare module 'fastify' {
  interface FastifyRequest {
    identity: AccessTokenClaims | null;
  }
}

const internalHeaderNames = Object.values(InternalHeaders);

export function stripInternalHeaders<T extends Record<string, unknown>>(headers: T): T {
  const copy = { ...headers };
  for (const name of internalHeaderNames) delete copy[name];
  return copy;
}

/** Заголовки для upstream: клиентские x-tacker-* удаляются, идентичность ставит только gateway. */
export function upstreamHeaders<T extends Record<string, unknown>>(
  request: Pick<FastifyRequest, 'identity'>,
  headers: T,
): T {
  const clean = stripInternalHeaders(headers);
  if (!request.identity) return clean;
  return {
    ...clean,
    [InternalHeaders.userId]: request.identity.userId,
    [InternalHeaders.sessionId]: request.identity.sessionId,
  };
}

export function createAuthenticate(jwtSecret: string) {
  return async function authenticate(request: FastifyRequest, reply: FastifyReply) {
    const token = request.cookies[ACCESS_TOKEN_COOKIE];
    request.identity = token ? await verifyAccessToken(token, jwtSecret) : null;

    const path = request.url.split('?')[0] ?? '';
    if (PublicApiRoutes.includes(path)) return;

    if (!request.identity) {
      return sendError(reply, 401, 'UNAUTHENTICATED', 'Требуется вход');
    }
  };
}
