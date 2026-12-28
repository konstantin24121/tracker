import type { ConnectorsConfig } from '../config.js';
import { ConnectionInvalidError } from '../connections/errors.js';
import type { ConnectionDoc, ConnectionsRepository } from '../connections/repository.js';
import {
  isJiraCredentials,
  type CredentialsRepository,
  type JiraCredentials,
} from '../credentials/repository.js';
import type { JiraSession } from './client.js';
import { refreshJiraTokens, type JiraOAuthConfig } from './oauth.js';

const REFRESH_SKEW_MS = 60_000;

export { ConnectionInvalidError };

export async function getValidJiraCredentials(
  config: ConnectorsConfig,
  connections: ConnectionsRepository,
  credentials: CredentialsRepository,
  connection: ConnectionDoc,
): Promise<JiraCredentials> {
  const stored = await credentials.read(connection._id);
  if (!stored || !isJiraCredentials(stored)) {
    await connections.markInvalid(connection._id);
    throw new ConnectionInvalidError('Креды подключения не найдены');
  }

  if (stored.kind === 'api_token') return stored;

  const expiresAt = Date.parse(stored.expiresAt);
  if (Number.isFinite(expiresAt) && expiresAt - REFRESH_SKEW_MS > Date.now()) {
    return stored;
  }

  const oauth: JiraOAuthConfig = {
    clientId: config.ATLASSIAN_CLIENT_ID,
    clientSecret: config.ATLASSIAN_CLIENT_SECRET,
    redirectUri: config.jiraRedirectUri,
  };

  try {
    const refreshed = await refreshJiraTokens(oauth, stored.refreshToken);
    const next = { kind: 'oauth' as const, ...refreshed };
    await credentials.save(connection._id, connection.ownerId, next);
    return next;
  } catch {
    await connections.markInvalid(connection._id);
    throw new ConnectionInvalidError('Не удалось обновить токен Jira');
  }
}

export function toJiraSession(
  connection: ConnectionDoc,
  credentials: JiraCredentials,
): JiraSession {
  if (credentials.kind === 'api_token') {
    return {
      method: 'api_token',
      email: credentials.email,
      apiToken: credentials.apiToken,
      baseUrl: connection.baseUrl,
    };
  }
  if (!connection.cloudId) {
    throw new ConnectionInvalidError('У OAuth-подключения нет cloudId');
  }
  return {
    method: 'oauth',
    cloudId: connection.cloudId,
    accessToken: credentials.accessToken,
    baseUrl: connection.baseUrl,
  };
}
