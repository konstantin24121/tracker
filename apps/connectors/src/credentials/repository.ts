import { ObjectId, type Collection, type Db } from 'mongodb';
import { decryptJson, encryptJson, type EncryptedPayload } from '../crypto/secrets.js';

export interface JiraCredentials {
  accessToken: string;
  refreshToken: string;
  expiresAt: string;
  scopes: string;
}

interface CredentialDoc {
  _id: ObjectId;
  connectionId: ObjectId;
  ownerId: string;
  payload: EncryptedPayload;
  updatedAt: Date;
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
    return decryptJson<JiraCredentials>(this.encryptionKey, doc.payload);
  }

  async deleteByConnectionId(connectionId: ObjectId): Promise<void> {
    await this.collection.deleteOne({ connectionId });
  }
}
