import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import type { Db } from 'mongodb';
import { ZodError } from 'zod';
import { loggerOptions, sendError } from '@tacker/service-kit';
import type { ConnectorsConfig } from './config.js';
import { ConnectionsRepository } from './connections/repository.js';
import { CredentialsRepository } from './credentials/repository.js';
import { connectionRoutes } from './routes/connections.js';
import { gitlabRoutes } from './routes/gitlab.js';
import { slackRoutes } from './routes/slack.js';

export async function buildApp(config: ConnectorsConfig, db: Db) {
  const app = Fastify({ logger: loggerOptions('connectors'), trustProxy: true });

  await app.register(cookie, { secret: config.JWT_SECRET });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof ZodError) {
      return sendError(reply, 400, 'VALIDATION_FAILED', error.issues[0]?.message ?? 'Bad request');
    }
    request.log.error({ err: error }, 'Необработанная ошибка');
    return sendError(reply, 500, 'INTERNAL', 'Внутренняя ошибка');
  });

  const connections = new ConnectionsRepository(db);
  const credentials = new CredentialsRepository(db, config.encryptionKey);
  await Promise.all([connections.ensureIndexes(), credentials.ensureIndexes()]);

  app.get('/health', async () => ({ status: 'ok' }));
  await app.register(connectionRoutes, { config, connections, credentials });
  await app.register(gitlabRoutes, { connections, credentials });
  await app.register(slackRoutes, { config, connections, credentials });

  return app;
}
