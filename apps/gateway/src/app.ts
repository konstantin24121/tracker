import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import proxy from '@fastify/http-proxy';
import { ApiRoutes } from '@tacker/shared';
import { errorBody, loggerOptions, sendError } from '@tacker/service-kit';
import { createAuthenticate, upstreamHeaders } from './authenticate.js';
import type { GatewayConfig } from './config.js';

/** Таблица маршрутизации: публичный префикс → внутренний сервис. */
function upstreams(config: GatewayConfig) {
  return [
    { prefix: '/api/auth', upstream: config.AUTH_SERVICE_URL, rewritePrefix: '/auth' },
    { prefix: '/api/connections', upstream: config.CONNECTORS_URL, rewritePrefix: '/connections' },
    { prefix: '/api/agent', upstream: config.AGENT_URL, rewritePrefix: '/agent' },
    { prefix: '/api/flows', upstream: config.FLOWS_URL, rewritePrefix: '/flows' },
  ];
}

export async function buildApp(config: GatewayConfig) {
  const app = Fastify({ logger: loggerOptions('gateway'), trustProxy: true, bodyLimit: 1_500_000 });

  await app.register(cookie);
  app.decorateRequest('identity', null);

  const authenticate = createAuthenticate(config.JWT_SECRET);

  app.get(ApiRoutes.health, async () => ({ status: 'ok' }));

  for (const route of upstreams(config)) {
    await app.register(proxy, {
      ...route,
      preHandler: authenticate,
      http: { requestOptions: { timeout: route.prefix === '/api/agent' ? 0 : 130_000 } },
      replyOptions: {
        rewriteRequestHeaders: (request, headers) => upstreamHeaders(request, headers),
        onError: (reply, { error }) => {
          reply.log.error({ err: error, upstream: route.upstream }, 'Upstream недоступен');
          return reply
            .status(502)
            .send(errorBody('UPSTREAM_UNAVAILABLE', 'Сервис временно недоступен'));
        },
      },
    });
  }

  app.setNotFoundHandler((_request, reply) => sendError(reply, 404, 'NOT_FOUND', 'Не найдено'));

  return app;
}
