import type { FastifyServerOptions } from 'fastify';

export function loggerOptions(service: string): FastifyServerOptions['logger'] {
  const isDev = process.env.NODE_ENV !== 'production';
  return {
    level: process.env.LOG_LEVEL ?? 'info',
    base: { service },
    redact: ['req.headers.cookie', 'req.headers.authorization', 'res.headers["set-cookie"]'],
    ...(isDev && {
      transport: {
        target: 'pino-pretty',
        options: { translateTime: 'HH:MM:ss', ignore: 'pid,hostname,service', singleLine: true },
      },
    }),
  };
}
