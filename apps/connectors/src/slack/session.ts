import { ConnectionInvalidError } from '../connections/errors.js';
import type { ConnectionDoc, ConnectionsRepository } from '../connections/repository.js';
import {
  isSlackCredentials,
  type CredentialsRepository,
  type SlackApiTokenCredentials,
} from '../credentials/repository.js';
import type { SlackSession } from './client.js';

export async function getValidSlackCredentials(
  connections: ConnectionsRepository,
  credentials: CredentialsRepository,
  connection: ConnectionDoc,
): Promise<SlackApiTokenCredentials> {
  const stored = await credentials.read(connection._id);
  if (!stored || !isSlackCredentials(stored)) {
    await connections.markInvalid(connection._id);
    throw new ConnectionInvalidError('Креды подключения не найдены');
  }
  return stored;
}

export function toSlackSession(
  connection: ConnectionDoc,
  credentials: SlackApiTokenCredentials,
): SlackSession {
  return {
    method: connection.authMethod === 'oauth' ? 'oauth' : 'api_token',
    apiToken: credentials.apiToken,
    baseUrl: connection.baseUrl,
  };
}
