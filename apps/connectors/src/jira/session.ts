import type { ConnectorsConfig } from '../config.js';
import type { ConnectionDoc, ConnectionsRepository } from '../connections/repository.js';
import type { CredentialsRepository, JiraCredentials } from '../credentials/repository.js';
import { refreshJiraTokens, type JiraOAuthConfig } from './oauth.js';

const REFRESH_SKEW_MS = 60_000;

export class ConnectionInvalidError extends Error {}

export async function getValidJiraCredentials(
  config: ConnectorsConfig,
  connections: ConnectionsRepository,
  credentials: CredentialsRepository,
  connection: ConnectionDoc,
): Promise<JiraCredentials> {
  const stored = await credentials.read(connection._id);
  if (!stored) {
    await connections.markInvalid(connection._id);
    throw new ConnectionInvalidError('Креды подключения не найдены');
  }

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
    await credentials.save(connection._id, connection.ownerId, refreshed);
    return refreshed;
  } catch {
    await connections.markInvalid(connection._id);
    throw new ConnectionInvalidError('Не удалось обновить токен Jira');
  }
}
