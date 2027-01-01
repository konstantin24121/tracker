import { ObjectId, type Collection, type Db } from 'mongodb';
import {
  emptyFlowSettings,
  normalizeFlowSettings,
  type Flow,
  type FlowSettings,
  type FlowStatus,
} from '@tacker/shared';

export interface FlowDoc {
  _id: ObjectId;
  ownerId: string;
  title: string;
  status: FlowStatus;
  settings: FlowSettings;
  instructions: string;
  createdAt: Date;
  updatedAt: Date;
}

export class FlowsRepository {
  private readonly collection: Collection<FlowDoc>;

  constructor(db: Db) {
    this.collection = db.collection<FlowDoc>('flows');
  }

  async ensureIndexes(): Promise<void> {
    await this.collection.createIndexes([{ key: { ownerId: 1, updatedAt: -1 } }]);
  }

  async listByOwner(ownerId: string): Promise<FlowDoc[]> {
    return this.collection.find({ ownerId }).sort({ updatedAt: -1 }).toArray();
  }

  async findOwned(id: string, ownerId: string): Promise<FlowDoc | null> {
    if (!ObjectId.isValid(id)) return null;
    return this.collection.findOne({ _id: new ObjectId(id), ownerId });
  }

  async create(input: { ownerId: string; title: string }): Promise<FlowDoc> {
    const now = new Date();
    const doc: FlowDoc = {
      _id: new ObjectId(),
      ownerId: input.ownerId,
      title: input.title,
      status: 'draft',
      settings: emptyFlowSettings(),
      instructions: '',
      createdAt: now,
      updatedAt: now,
    };
    await this.collection.insertOne(doc);
    return doc;
  }

  async updateOwned(
    id: string,
    ownerId: string,
    patch: { title?: string; settings?: FlowSettings; instructions?: string },
  ): Promise<FlowDoc | null> {
    if (!ObjectId.isValid(id)) return null;
    const $set: Record<string, unknown> = { updatedAt: new Date() };
    if (patch.title !== undefined) $set.title = patch.title;
    if (patch.settings !== undefined) $set.settings = patch.settings;
    if (patch.instructions !== undefined) $set.instructions = patch.instructions;
    return this.collection.findOneAndUpdate(
      { _id: new ObjectId(id), ownerId },
      { $set },
      { returnDocument: 'after' },
    );
  }
}

export function toFlowDto(doc: FlowDoc): Flow {
  return {
    id: doc._id.toHexString(),
    ownerId: doc.ownerId,
    title: doc.title,
    status: doc.status,
    settings: normalizeFlowSettings(doc.settings),
    instructions: doc.instructions ?? '',
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}
