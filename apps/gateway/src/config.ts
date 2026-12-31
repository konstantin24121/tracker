import { z } from 'zod';
import { loadConfig } from '@tacker/service-kit';

const ConfigSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  HOST: z.string().default('127.0.0.1'),
  GATEWAY_PORT: z.coerce.number().int().positive().default(4000),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET должен быть не короче 32 символов'),
  AUTH_SERVICE_URL: z.url().default('http://127.0.0.1:4001'),
  CONNECTORS_URL: z.url().default('http://127.0.0.1:4002'),
  AGENT_URL: z.url().default('http://127.0.0.1:4003'),
  FLOWS_URL: z.url().default('http://127.0.0.1:4004'),
});

export type GatewayConfig = z.infer<typeof ConfigSchema>;

export const readConfig = (): GatewayConfig => loadConfig(ConfigSchema);
