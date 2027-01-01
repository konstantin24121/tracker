import Fastify from 'fastify';
import type { Db } from 'mongodb';
import { ZodError } from 'zod';
import { loggerOptions, sendError } from '@tacker/service-kit';
import type { AgentConfig } from './config.js';
import { AgentConnectionsRepository } from './connections/repository.js';
import { ConversationsRepository } from './conversations/repository.js';
import { AgentCredentialsRepository } from './credentials/repository.js';
import { agentRoutes } from './routes/agent.js';

export async function buildApp(config: AgentConfig, db: Db) {
  const app = Fastify({ logger: loggerOptions('agent'), trustProxy: true, bodyLimit: 1_500_000 });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof ZodError) {
      return sendError(reply, 400, 'VALIDATION_FAILED', error.issues[0]?.message ?? 'Bad request');
    }
    request.log.error({ err: error }, 'Необработанная ошибка');
    return sendError(reply, 500, 'INTERNAL', 'Внутренняя ошибка');
  });

  const connections = new AgentConnectionsRepository(db);
  const credentials = new AgentCredentialsRepository(db, config.encryptionKey);
  const conversations = new ConversationsRepository(db);
  await Promise.all([
    connections.ensureIndexes(),
    credentials.ensureIndexes(),
    conversations.ensureIndexes(),
  ]);

  app.get('/health', async () => ({ status: 'ok' }));
  await app.register(agentRoutes, { config, connections, credentials, conversations });

  return app;
}
