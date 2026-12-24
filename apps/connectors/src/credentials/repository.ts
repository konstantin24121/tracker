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

export type JiraCredentials = JiraOAuthCredentials | JiraApiTokenCredentials;

interface CredentialDoc {
  _id: ObjectId;
  connectionId: ObjectId;
  ownerId: string;
  payload: EncryptedPayload;
  updatedAt: Date;
}

function normalizeCredentials(
  value: JiraCredentials | Omit<JiraOAuthCredentials, 'kind'>,
): JiraCredentials {
  if ('kind' in value && value.kind === 'api_token') return value;
  if ('kind' in value && value.kind === 'oauth') return value;
  return {
    kind: 'oauth',
    accessToken: value.accessToken,
    refreshToken: value.refreshToken,
    expiresAt: value.expiresAt,
    scopes: value.scopes,
  };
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

  async save(connectionId: ObjectId, ownerId: string, credentials: JiraCredentials): Promise<void> {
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

  async read(connectionId: ObjectId): Promise<JiraCredentials | null> {
    const doc = await this.collection.findOne({ connectionId });
    if (!doc) return null;
    return normalizeCredentials(decryptJson(this.encryptionKey, doc.payload));
  }

  async deleteByConnectionId(connectionId: ObjectId): Promise<void> {
    await this.collection.deleteOne({ connectionId });
  }
}
