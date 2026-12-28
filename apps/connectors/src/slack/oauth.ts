import { randomBytes } from 'node:crypto';
import { z } from 'zod';

const AUTHORIZE_URL = 'https://slack.com/oauth/v2/authorize';
const TOKEN_URL = 'https://slack.com/api/oauth.v2.access';

export const SLACK_USER_SCOPES = [
  'channels:history',
  'groups:history',
  'im:history',
  'mpim:history',
  'channels:read',
  'groups:read',
  'im:read',
  'mpim:read',
  'users:read',
  'users:read.email',
  'search:read',
] as const;

export interface SlackOAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

export interface SlackOAuthResult {
  accessToken: string;
  teamName: string | null;
  teamUrl: string | null;
  userId: string | null;
}

const TokenResponse = z.object({
  ok: z.boolean(),
  error: z.string().optional(),
  authed_user: z
    .object({
      id: z.string().optional(),
      access_token: z.string().optional(),
      scope: z.string().optional(),
      token_type: z.string().optional(),
    })
    .optional(),
  team: z
    .object({
      id: z.string().optional(),
      name: z.string().optional(),
    })
    .optional(),
});

export function createSlackAuthorizationUrl(config: SlackOAuthConfig, state: string): string {
  const url = new URL(AUTHORIZE_URL);
  url.search = new URLSearchParams({
    client_id: config.clientId,
    user_scope: SLACK_USER_SCOPES.join(','),
    redirect_uri: config.redirectUri,
    state,
  }).toString();
  return url.toString();
}

export function createOAuthState(): string {
  return randomBytes(32).toString('base64url');
}

export async function exchangeSlackCode(
  config: SlackOAuthConfig,
  code: string,
): Promise<SlackOAuthResult> {
  const body = new URLSearchParams({
    client_id: config.clientId,
    client_secret: config.clientSecret,
    code,
    redirect_uri: config.redirectUri,
  });
  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      accept: 'application/json',
    },
    body,
  });
  if (!response.ok) {
    throw new Error(`Slack token endpoint ответил ${response.status}: ${await response.text()}`);
  }
  const payload = TokenResponse.parse(await response.json());
  if (!payload.ok) {
    throw new Error(`Slack OAuth: ${payload.error ?? 'unknown_error'}`);
  }
  const accessToken = payload.authed_user?.access_token;
  if (!accessToken) {
    throw new Error('Slack не вернул user token');
  }
  return {
    accessToken,
    teamName: payload.team?.name?.trim() || null,
    teamUrl: null,
    userId: payload.authed_user?.id ?? null,
  };
}
