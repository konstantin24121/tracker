import { randomBytes } from 'node:crypto';
import { z } from 'zod';

const AUTHORIZE_URL = 'https://auth.atlassian.com/authorize';
const TOKEN_URL = 'https://auth.atlassian.com/oauth/token';
const RESOURCES_URL = 'https://api.atlassian.com/oauth/token/accessible-resources';

export const JIRA_OAUTH_SCOPES = ['read:jira-work', 'read:jira-user', 'offline_access'] as const;

export interface JiraOAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

export interface JiraTokenSet {
  accessToken: string;
  refreshToken: string;
  expiresAt: string;
  scopes: string;
}

export interface JiraAccessibleSite {
  id: string;
  name: string;
  url: string;
  scopes: string[];
}

const TokenResponse = z.object({
  access_token: z.string(),
  refresh_token: z.string().optional(),
  expires_in: z.number(),
  scope: z.string().optional(),
});

const AccessibleResources = z.array(
  z.object({
    id: z.string(),
    name: z.string(),
    url: z.url(),
    scopes: z.array(z.string()).default([]),
  }),
);

export function createJiraAuthorizationUrl(config: JiraOAuthConfig, state: string): string {
  const url = new URL(AUTHORIZE_URL);
  url.search = new URLSearchParams({
    audience: 'api.atlassian.com',
    client_id: config.clientId,
    scope: JIRA_OAUTH_SCOPES.join(' '),
    redirect_uri: config.redirectUri,
    state,
    response_type: 'code',
    prompt: 'consent',
  }).toString();
  return url.toString();
}

export function createOAuthState(): string {
  return randomBytes(32).toString('base64url');
}

async function requestTokens(body: Record<string, string>): Promise<z.infer<typeof TokenResponse>> {
  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(
      `Atlassian token endpoint ответил ${response.status}: ${await response.text()}`,
    );
  }
  return TokenResponse.parse(await response.json());
}

function toTokenSet(
  payload: z.infer<typeof TokenResponse>,
  fallbackRefreshToken?: string,
): JiraTokenSet {
  const refreshToken = payload.refresh_token ?? fallbackRefreshToken;
  if (!refreshToken) throw new Error('Atlassian не вернул refresh_token');
  return {
    accessToken: payload.access_token,
    refreshToken,
    expiresAt: new Date(Date.now() + payload.expires_in * 1000).toISOString(),
    scopes: payload.scope ?? JIRA_OAUTH_SCOPES.join(' '),
  };
}

export async function exchangeJiraCode(
  config: JiraOAuthConfig,
  code: string,
): Promise<JiraTokenSet> {
  const payload = await requestTokens({
    grant_type: 'authorization_code',
    client_id: config.clientId,
    client_secret: config.clientSecret,
    code,
    redirect_uri: config.redirectUri,
  });
  return toTokenSet(payload);
}

export async function refreshJiraTokens(
  config: JiraOAuthConfig,
  refreshToken: string,
): Promise<JiraTokenSet> {
  const payload = await requestTokens({
    grant_type: 'refresh_token',
    client_id: config.clientId,
    client_secret: config.clientSecret,
    refresh_token: refreshToken,
  });
  return toTokenSet(payload, refreshToken);
}

export async function listAccessibleSites(accessToken: string): Promise<JiraAccessibleSite[]> {
  const response = await fetch(RESOURCES_URL, {
    headers: { authorization: `Bearer ${accessToken}`, accept: 'application/json' },
  });
  if (!response.ok) {
    throw new Error(
      `Atlassian accessible-resources ответил ${response.status}: ${await response.text()}`,
    );
  }
  return AccessibleResources.parse(await response.json());
}
