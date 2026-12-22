import type { FastifyReply, FastifyRequest } from 'fastify';
import type { ApiErrorCode, ApiErrorResponse } from '@tacker/shared';

/**
 * Заголовки, которыми gateway передаёт идентичность пользователя во внутренние сервисы.
 * Gateway обязан вырезать их из входящих запросов клиентов.
 */
export const InternalHeaders = {
  userId: 'x-tacker-user-id',
  sessionId: 'x-tacker-session-id',
} as const;

export function errorBody(code: ApiErrorCode, message: string): ApiErrorResponse {
  return { error: { code, message } };
}

export function sendError(
  reply: FastifyReply,
  status: number,
  code: ApiErrorCode,
  message: string,
): FastifyReply {
  return reply.status(status).send(errorBody(code, message));
}

export interface InternalIdentity {
  userId: string;
  sessionId: string;
}

/** Идентичность, проставленная gateway. Внутренние сервисы не должны быть доступны снаружи. */
export function readInternalIdentity(request: FastifyRequest): InternalIdentity | null {
  const userId = request.headers[InternalHeaders.userId];
  const sessionId = request.headers[InternalHeaders.sessionId];
  if (typeof userId !== 'string' || typeof sessionId !== 'string') return null;
  return { userId, sessionId };
}
