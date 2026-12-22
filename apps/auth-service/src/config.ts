import { z } from 'zod';
import { loadConfig } from '@tacker/service-kit';

const ConfigSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PUBLIC_URL: z.url(),
  MONGO_URL: z.string().min(1),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET должен быть не короче 32 символов'),
  GOOGLE_CLIENT_ID: z.string().default(''),
  GOOGLE_CLIENT_SECRET: z.string().default(''),
  ALLOWED_EMAIL_DOMAINS: z
    .string()
    .default('')
    .transform((value) =>
      value
        .split(',')
        .map((domain) => domain.trim().toLowerCase())
        .filter(Boolean),
    ),
  HOST: z.string().default('127.0.0.1'),
  AUTH_SERVICE_PORT: z.coerce.number().int().positive().default(4001),
});

export type AuthConfig = z.infer<typeof ConfigSchema> & {
  publicUrl: URL;
  googleRedirectUri: string;
  secureCookies: boolean;
  googleConfigured: boolean;
};

export function readConfig(): AuthConfig {
  const env = loadConfig(ConfigSchema);
  const publicUrl = new URL(env.PUBLIC_URL);
  return {
    ...env,
    publicUrl,
    googleRedirectUri: new URL('/api/auth/google/callback', publicUrl).toString(),
    secureCookies: publicUrl.protocol === 'https:',
    googleConfigured: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
  };
}
