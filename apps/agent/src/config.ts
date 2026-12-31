import { z } from 'zod';
import { loadConfig, parseEncryptionKey } from '@tacker/service-kit';

const ConfigSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  MONGO_URL: z.string().min(1),
  AGENT_ENCRYPTION_KEY: z.string().min(1, 'AGENT_ENCRYPTION_KEY обязателен'),
  AGENT_CLAUDE_MODEL: z.string().min(1).default('claude-sonnet-4-6'),
  AGENT_OPENAI_MODEL: z.string().min(1).default('gpt-4.1'),
  AGENT_CURSOR_TIMEOUT_MS: z.coerce.number().int().positive().default(120_000),
  HOST: z.string().default('127.0.0.1'),
  AGENT_PORT: z.coerce.number().int().positive().default(4003),
  FLOWS_URL: z.url().default('http://127.0.0.1:4004'),
});

export type AgentConfig = z.infer<typeof ConfigSchema> & {
  encryptionKey: Buffer;
};

export function readConfig(): AgentConfig {
  const env = loadConfig(ConfigSchema);
  return {
    ...env,
    encryptionKey: parseEncryptionKey(env.AGENT_ENCRYPTION_KEY, 'AGENT_ENCRYPTION_KEY'),
  };
}
