import { ObjectId, type Collection, type Db } from 'mongodb';
import { decryptJson, encryptJson, type EncryptedPayload } from '../crypto/secrets.js';

export interface JiraOAuthCredentials {
  kind: 'oauth';
  accessToken: string;
  refreshToken: string;
  expiresAt: string;
  scopes: string;
}

export interface JiraApiTokenCredentials {
  kind: 'api_token';
  email: string;
  apiToken: string;
}

export interface GitLabApiTokenCredentials {
  kind: 'gitlab_api_token';
  apiToken: string;
}

export interface SlackApiTokenCredentials {
  kind: 'slack_api_token';
  apiToken: string;
}

export type JiraCredentials = JiraOAuthCredentials | JiraApiTokenCredentials;
export type StoredCredentials =
  JiraCredentials | GitLabApiTokenCredentials | SlackApiTokenCredentials;

interface CredentialDoc {
  _id: ObjectId;
  connectionId: ObjectId;
  ownerId: string;
  payload: EncryptedPayload;
  updatedAt: Date;
}

function normalizeCredentials(
  value: StoredCredentials | Omit<JiraOAuthCredentials, 'kind'>,
): StoredCredentials {
  if ('kind' in value && value.kind === 'api_token') return value;
  if ('kind' in value && value.kind === 'gitlab_api_token') return value;
  if ('kind' in value && value.kind === 'slack_api_token') return value;
  if ('kind' in value && value.kind === 'oauth') return value;
  return {
    kind: 'oauth',
    accessToken: value.accessToken,
    refreshToken: value.refreshToken,
    expiresAt: value.expiresAt,
    scopes: value.scopes,
  };
}

export function isJiraCredentials(value: StoredCredentials): value is JiraCredentials {
  return value.kind === 'oauth' || value.kind === 'api_token';
}

export function isGitLabCredentials(value: StoredCredentials): value is GitLabApiTokenCredentials {
  return value.kind === 'gitlab_api_token';
}

export function isSlackCredentials(value: StoredCredentials): value is SlackApiTokenCredentials {
  return value.kind === 'slack_api_token';
}

export class CredentialsRepository {
  private readonly collection: Collection<CredentialDoc>;

  constructor(
    db: Db,
    private readonly encryptionKey: Buffer,
  ) {
    this.collection = db.collection<CredentialDoc>('credentials');
  }

  async ensureIndexes(): Promise<void> {
    await this.collection.createIndexes([{ key: { connectionId: 1 }, unique: true }]);
  }

  async save(
    connectionId: ObjectId,
    ownerId: string,
    credentials: StoredCredentials,
  ): Promise<void> {
    await this.collection.updateOne(
      { connectionId },
      {
        $set: {
          ownerId,
          payload: encryptJson(this.encryptionKey, credentials),
          updatedAt: new Date(),
        },
        $setOnInsert: { connectionId },
      },
      { upsert: true },
    );
  }

  async read(connectionId: ObjectId): Promise<StoredCredentials | null> {
    const doc = await this.collection.findOne({ connectionId });
    if (!doc) return null;
    return normalizeCredentials(decryptJson(this.encryptionKey, doc.payload));
  }

  async deleteByConnectionId(connectionId: ObjectId): Promise<void> {
    await this.collection.deleteOne({ connectionId });
  }
}
