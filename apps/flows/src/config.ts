import { z } from 'zod';
import { loadConfig } from '@tacker/service-kit';

const ConfigSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  MONGO_URL: z.string().min(1),
  HOST: z.string().default('127.0.0.1'),
  FLOWS_PORT: z.coerce.number().int().positive().default(4004),
});

export type FlowsConfig = z.infer<typeof ConfigSchema>;

export const readConfig = (): FlowsConfig => loadConfig(ConfigSchema);
