import { ObjectId, type Collection, type Db } from 'mongodb';
import type { AgentConnection, AgentKind, ConnectionStatus } from '@tacker/shared';

export interface AgentConnectionDoc {
  _id: ObjectId;
  ownerId: string;
  kind: AgentKind;
  name: string;
  baseUrl: string;
  status: ConnectionStatus;
  accountLabel: string | null;
  model: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export class AgentConnectionsRepository {
  private readonly collection: Collection<AgentConnectionDoc>;

  constructor(db: Db) {
    this.collection = db.collection<AgentConnectionDoc>('agent_connections');
  }

  async ensureIndexes(): Promise<void> {
    await this.collection.createIndexes([
      { key: { ownerId: 1, kind: 1 }, unique: true },
      { key: { ownerId: 1 } },
    ]);
  }

  async listByOwner(ownerId: string): Promise<AgentConnectionDoc[]> {
    return this.collection.find({ ownerId }).toArray();
  }

  async findByOwnerAndKind(ownerId: string, kind: AgentKind): Promise<AgentConnectionDoc | null> {
    return this.collection.findOne({ ownerId, kind });
  }

  async findOwned(id: string, ownerId: string): Promise<AgentConnectionDoc | null> {
    if (!ObjectId.isValid(id)) return null;
    return this.collection.findOne({ _id: new ObjectId(id), ownerId });
  }

  async upsert(input: {
    ownerId: string;
    kind: AgentKind;
    name: string;
    baseUrl: string;
    accountLabel: string | null;
    model: string | null;
  }): Promise<AgentConnectionDoc> {
    const now = new Date();
    const doc = await this.collection.findOneAndUpdate(
      { ownerId: input.ownerId, kind: input.kind },
      {
        $set: {
          name: input.name,
          baseUrl: input.baseUrl,
          status: 'active',
          accountLabel: input.accountLabel,
          model: input.model,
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
    if (!doc) throw new Error(`Не удалось сохранить подключение агента ${input.kind}`);
    return doc;
  }

  async markInvalid(id: ObjectId): Promise<void> {
    await this.collection.updateOne(
      { _id: id },
      { $set: { status: 'invalid_credentials', updatedAt: new Date() } },
    );
  }

  async deleteOwned(id: string, ownerId: string): Promise<AgentConnectionDoc | null> {
    if (!ObjectId.isValid(id)) return null;
    return this.collection.findOneAndDelete({ _id: new ObjectId(id), ownerId });
  }
}

export function toAgentConnectionDto(doc: AgentConnectionDoc): AgentConnection {
  return {
    id: doc._id.toHexString(),
    ownerId: doc.ownerId,
    kind: doc.kind,
    name: doc.name,
    baseUrl: doc.baseUrl,
    status: doc.status,
    accountLabel: doc.accountLabel,
    model: doc.model,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}
