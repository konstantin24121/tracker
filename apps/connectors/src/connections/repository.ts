import { ObjectId, type Collection, type Db } from 'mongodb';
import {
  defaultPermissions,
  type Connection,
  type ConnectionAuthMethod,
  type ConnectionPermissionMode,
  type ConnectionStatus,
  type SourceKind,
} from '@tacker/shared';

export interface ConnectionDoc {
  _id: ObjectId;
  ownerId: string;
  kind: SourceKind;
  name: string;
  baseUrl: string;
  status: ConnectionStatus;
  authMethod: ConnectionAuthMethod;
  accountLabel: string | null;
  siteName: string | null;
  cloudId: string | null;
  permissions: Record<string, ConnectionPermissionMode>;
  createdAt: Date;
  updatedAt: Date;
}

export class ConnectionsRepository {
  private readonly collection: Collection<ConnectionDoc>;

  constructor(db: Db) {
    this.collection = db.collection<ConnectionDoc>('connections');
  }

  async ensureIndexes(): Promise<void> {
    await this.collection.createIndexes([
      { key: { ownerId: 1, kind: 1 }, unique: true },
      { key: { ownerId: 1 } },
    ]);
  }

  async listByOwner(ownerId: string): Promise<ConnectionDoc[]> {
    return this.collection.find({ ownerId }).toArray();
  }

  async findByOwnerAndKind(ownerId: string, kind: SourceKind): Promise<ConnectionDoc | null> {
    return this.collection.findOne({ ownerId, kind });
  }

  async findOwned(id: string, ownerId: string): Promise<ConnectionDoc | null> {
    if (!ObjectId.isValid(id)) return null;
    return this.collection.findOne({ _id: new ObjectId(id), ownerId });
  }

  async upsertJira(input: {
    ownerId: string;
    name: string;
    baseUrl: string;
    authMethod: ConnectionAuthMethod;
    accountLabel: string | null;
    siteName: string | null;
    cloudId: string | null;
  }): Promise<ConnectionDoc> {
    return this.upsert({ ...input, kind: 'jira' });
  }

  async upsertGitLab(input: {
    ownerId: string;
    name: string;
    baseUrl: string;
    authMethod: ConnectionAuthMethod;
    accountLabel: string | null;
    siteName: string | null;
  }): Promise<ConnectionDoc> {
    return this.upsert({ ...input, kind: 'gitlab', cloudId: null });
  }

  async upsertSlack(input: {
    ownerId: string;
    name: string;
    baseUrl: string;
    authMethod: ConnectionAuthMethod;
    accountLabel: string | null;
    siteName: string | null;
  }): Promise<ConnectionDoc> {
    return this.upsert({ ...input, kind: 'slack', cloudId: null });
  }

  private async upsert(input: {
    ownerId: string;
    kind: SourceKind;
    name: string;
    baseUrl: string;
    authMethod: ConnectionAuthMethod;
    accountLabel: string | null;
    siteName: string | null;
    cloudId: string | null;
  }): Promise<ConnectionDoc> {
    const now = new Date();
    const existing = await this.findByOwnerAndKind(input.ownerId, input.kind);
    const permissions = existing?.permissions ?? defaultPermissions(input.kind);
    const doc = await this.collection.findOneAndUpdate(
      { ownerId: input.ownerId, kind: input.kind },
      {
        $set: {
          name: input.name,
          baseUrl: input.baseUrl,
          status: 'active',
          authMethod: input.authMethod,
          accountLabel: input.accountLabel,
          siteName: input.siteName,
          cloudId: input.cloudId,
          permissions,
          updatedAt: now,
        },
        $setOnInsert: {
          ownerId: input.ownerId,
          kind: input.kind,
          createdAt: now,
        },
      },
      { upsert: true, returnDocument: 'after' },
    );
    if (!doc) throw new Error(`Не удалось сохранить подключение ${input.kind}`);
    return doc;
  }

  async updatePermissions(
    id: string,
    ownerId: string,
    permissions: Record<string, ConnectionPermissionMode>,
  ): Promise<ConnectionDoc | null> {
    if (!ObjectId.isValid(id)) return null;
    return this.collection.findOneAndUpdate(
      { _id: new ObjectId(id), ownerId },
      { $set: { permissions, updatedAt: new Date() } },
      { returnDocument: 'after' },
    );
  }

  async markInvalid(id: ObjectId): Promise<void> {
    await this.collection.updateOne(
      { _id: id },
      { $set: { status: 'invalid_credentials', updatedAt: new Date() } },
    );
  }

  async deleteOwned(id: string, ownerId: string): Promise<ConnectionDoc | null> {
    if (!ObjectId.isValid(id)) return null;
    return this.collection.findOneAndDelete({ _id: new ObjectId(id), ownerId });
  }
}

export function toConnectionDto(doc: ConnectionDoc): Connection {
  return {
    id: doc._id.toHexString(),
    ownerId: doc.ownerId,
    kind: doc.kind,
    name: doc.name,
    baseUrl: doc.baseUrl,
    status: doc.status,
    authMethod: doc.authMethod ?? 'oauth',
    accountLabel: doc.accountLabel,
    siteName: doc.siteName,
    permissions: doc.permissions,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}
