import { ConnectionInvalidError } from '../connections/errors.js';
import type { ConnectionDoc, ConnectionsRepository } from '../connections/repository.js';
import {
  isGitLabCredentials,
  type CredentialsRepository,
  type GitLabApiTokenCredentials,
} from '../credentials/repository.js';
import type { GitLabSession } from './client.js';

export async function getValidGitLabCredentials(
  connections: ConnectionsRepository,
  credentials: CredentialsRepository,
  connection: ConnectionDoc,
): Promise<GitLabApiTokenCredentials> {
  const stored = await credentials.read(connection._id);
  if (!stored || !isGitLabCredentials(stored)) {
    await connections.markInvalid(connection._id);
    throw new ConnectionInvalidError('Креды подключения не найдены');
  }
  return stored;
}

export function toGitLabSession(
  connection: ConnectionDoc,
  credentials: GitLabApiTokenCredentials,
): GitLabSession {
  return {
    method: 'api_token',
    apiToken: credentials.apiToken,
    baseUrl: connection.baseUrl,
  };
}
