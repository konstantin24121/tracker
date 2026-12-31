import Fastify from 'fastify';
import type { Db } from 'mongodb';
import { ZodError } from 'zod';
import { loggerOptions, sendError } from '@tacker/service-kit';
import { FlowsRepository } from './repository.js';
import { flowRoutes } from './routes/flows.js';

export async function buildApp(db: Db) {
  const app = Fastify({ logger: loggerOptions('flows'), trustProxy: true });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof ZodError) {
      return sendError(reply, 400, 'VALIDATION_FAILED', error.issues[0]?.message ?? 'Bad request');
    }
    request.log.error({ err: error }, 'Необработанная ошибка');
    return sendError(reply, 500, 'INTERNAL', 'Внутренняя ошибка');
  });

  const flows = new FlowsRepository(db);
  await flows.ensureIndexes();

  app.get('/health', async () => ({ status: 'ok' }));
  await app.register(flowRoutes, { flows });

  return app;
}
