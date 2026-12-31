import { ObjectId, type Collection, type Db } from 'mongodb';
import type {
  AgentKind,
  Conversation,
  ConversationMessage,
  ConversationRole,
} from '@tacker/shared';

interface ConversationMessageDoc {
  id: string;
  role: ConversationRole;
  content: string;
  createdAt: Date;
}

export interface ConversationDoc {
  _id: ObjectId;
  ownerId: string;
  connectionId: string;
  kind: AgentKind;
  cursorAgentId: string | null;
  messages: ConversationMessageDoc[];
  createdAt: Date;
  updatedAt: Date;
}

export class ConversationsRepository {
  private readonly collection: Collection<ConversationDoc>;

  constructor(db: Db) {
    this.collection = db.collection<ConversationDoc>('conversations');
  }

  async ensureIndexes(): Promise<void> {
    await this.collection.createIndexes([{ key: { ownerId: 1, updatedAt: -1 } }]);
  }

  async findCurrent(ownerId: string): Promise<ConversationDoc | null> {
    return this.collection.find({ ownerId }).sort({ updatedAt: -1 }).limit(1).next();
  }

  async findOwned(id: string, ownerId: string): Promise<ConversationDoc | null> {
    if (!ObjectId.isValid(id)) return null;
    return this.collection.findOne({ _id: new ObjectId(id), ownerId });
  }

  async create(input: {
    ownerId: string;
    connectionId: string;
    kind: AgentKind;
  }): Promise<ConversationDoc> {
    const now = new Date();
    const doc: ConversationDoc = {
      _id: new ObjectId(),
      ownerId: input.ownerId,
      connectionId: input.connectionId,
      kind: input.kind,
      cursorAgentId: null,
      messages: [],
      createdAt: now,
      updatedAt: now,
    };
    await this.collection.insertOne(doc);
    return doc;
  }

  async appendMessages(
    id: ObjectId,
    messages: ConversationMessageDoc[],
    cursorAgentId?: string | null,
  ): Promise<ConversationDoc | null> {
    const update: Record<string, unknown> = {
      $push: { messages: { $each: messages } },
      $set: { updatedAt: new Date() },
    };
    if (cursorAgentId !== undefined) {
      (update.$set as Record<string, unknown>).cursorAgentId = cursorAgentId;
    }
    return this.collection.findOneAndUpdate({ _id: id }, update, { returnDocument: 'after' });
  }

  async deleteCurrent(ownerId: string): Promise<void> {
    const current = await this.findCurrent(ownerId);
    if (!current) return;
    await this.collection.deleteOne({ _id: current._id, ownerId });
  }
}

export function toConversationDto(doc: ConversationDoc): Conversation {
  return {
    id: doc._id.toHexString(),
    ownerId: doc.ownerId,
    connectionId: doc.connectionId,
    kind: doc.kind,
    messages: doc.messages.map((message): ConversationMessage => ({
      id: message.id,
      role: message.role,
      content: message.content,
      createdAt: message.createdAt.toISOString(),
    })),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export function newMessage(role: ConversationRole, content: string): ConversationMessageDoc {
  return {
    id: new ObjectId().toHexString(),
    role,
    content,
    createdAt: new Date(),
  };
}
