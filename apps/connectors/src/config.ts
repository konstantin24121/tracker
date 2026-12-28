import { z } from 'zod';
import { loadConfig } from '@tacker/service-kit';

const ConfigSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PUBLIC_URL: z.url(),
  MONGO_URL: z.string().min(1),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET должен быть не короче 32 символов'),
  CONNECTORS_ENCRYPTION_KEY: z.string().min(1, 'CONNECTORS_ENCRYPTION_KEY обязателен'),
  ATLASSIAN_CLIENT_ID: z.string().default(''),
  ATLASSIAN_CLIENT_SECRET: z.string().default(''),
  SLACK_CLIENT_ID: z.string().default(''),
  SLACK_CLIENT_SECRET: z.string().default(''),
  HOST: z.string().default('127.0.0.1'),
  CONNECTORS_PORT: z.coerce.number().int().positive().default(4002),
});

export type ConnectorsConfig = z.infer<typeof ConfigSchema> & {
  publicUrl: URL;
  jiraRedirectUri: string;
  slackRedirectUri: string;
  secureCookies: boolean;
  jiraOauthConfigured: boolean;
  slackOauthConfigured: boolean;
  encryptionKey: Buffer;
};

function parseEncryptionKey(value: string): Buffer {
  const key = Buffer.from(value, 'base64');
  if (key.length !== 32) {
    throw new Error('CONNECTORS_ENCRYPTION_KEY должен быть 32 байта в base64');
  }
  return key;
}

export function readConfig(): ConnectorsConfig {
  const env = loadConfig(ConfigSchema);
  const publicUrl = new URL(env.PUBLIC_URL);
  return {
    ...env,
    publicUrl,
    jiraRedirectUri: new URL('/api/connections/jira/oauth/callback', publicUrl).toString(),
    slackRedirectUri: new URL('/api/connections/slack/oauth/callback', publicUrl).toString(),
    secureCookies: publicUrl.protocol === 'https:',
    jiraOauthConfigured: Boolean(env.ATLASSIAN_CLIENT_ID && env.ATLASSIAN_CLIENT_SECRET),
    slackOauthConfigured: Boolean(env.SLACK_CLIENT_ID && env.SLACK_CLIENT_SECRET),
    encryptionKey: parseEncryptionKey(env.CONNECTORS_ENCRYPTION_KEY),
  };
}
