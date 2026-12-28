import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import type { Db } from 'mongodb';
import { ZodError } from 'zod';
import { loggerOptions, sendError } from '@tacker/service-kit';
import type { AuthConfig } from './config.js';
import { UserMatchesRepository } from './matches/repository.js';
import { authRoutes } from './routes/auth.js';
import { userMatchesRoutes } from './routes/user-matches.js';
import { SessionsRepository } from './sessions/repository.js';
import { UsersRepository } from './users/repository.js';

export async function buildApp(config: AuthConfig, db: Db) {
  const app = Fastify({ logger: loggerOptions('auth-service'), trustProxy: true });

  await app.register(cookie, { secret: config.JWT_SECRET });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof ZodError) {
      return sendError(reply, 400, 'VALIDATION_FAILED', error.issues[0]?.message ?? 'Bad request');
    }
    request.log.error({ err: error }, 'Необработанная ошибка');
    return sendError(reply, 500, 'INTERNAL', 'Внутренняя ошибка');
  });

  const users = new UsersRepository(db);
  const sessions = new SessionsRepository(db);
  const matches = new UserMatchesRepository(db);
  await Promise.all([users.ensureIndexes(), sessions.ensureIndexes(), matches.ensureIndexes()]);

  app.get('/health', async () => ({ status: 'ok' }));
  await app.register(authRoutes, { config, users, sessions });
  await app.register(userMatchesRoutes, { matches, sessions });

  return app;
}
