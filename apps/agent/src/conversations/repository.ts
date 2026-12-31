import { ObjectId, type Collection, type Db } from 'mongodb';
import type {
  AgentKind,
  Conversation,
  ConversationListItem,
  ConversationMessage,
  ConversationRole,
  ConversationUsage,
} from '@tacker/shared';

interface ConversationMessageDoc {
  id: string;
  role: ConversationRole;
  content: string;
  thinking: string | null;
  thinkingSignature: string | null;
  thinkingDurationMs: number | null;
  createdAt: Date;
}

export interface ConversationDoc {
  _id: ObjectId;
  ownerId: string;
  flowId: string;
  connectionId: string;
  kind: AgentKind;
  cursorAgentId: string | null;
  usage: ConversationUsage | null;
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
    await this.collection.createIndexes([
      { key: { ownerId: 1, flowId: 1, updatedAt: -1 } },
      { key: { ownerId: 1, updatedAt: -1 } },
    ]);
  }

  async listByFlow(ownerId: string, flowId: string): Promise<ConversationDoc[]> {
    return this.collection.find({ ownerId, flowId }).sort({ createdAt: 1 }).toArray();
  }

  async findOwned(id: string, ownerId: string): Promise<ConversationDoc | null> {
    if (!ObjectId.isValid(id)) return null;
    return this.collection.findOne({ _id: new ObjectId(id), ownerId });
  }

  async create(input: {
    ownerId: string;
    flowId: string;
    connectionId: string;
    kind: AgentKind;
  }): Promise<ConversationDoc> {
    const now = new Date();
    const doc: ConversationDoc = {
      _id: new ObjectId(),
      ownerId: input.ownerId,
      flowId: input.flowId,
      connectionId: input.connectionId,
      kind: input.kind,
      cursorAgentId: null,
      usage: null,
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
    usage?: ConversationUsage | null,
  ): Promise<ConversationDoc | null> {
    const update: Record<string, unknown> = {
      $push: { messages: { $each: messages } },
      $set: { updatedAt: new Date() },
    };
    if (cursorAgentId !== undefined) {
      (update.$set as Record<string, unknown>).cursorAgentId = cursorAgentId;
    }
    if (usage !== undefined) {
      (update.$set as Record<string, unknown>).usage = usage;
    }
    return this.collection.findOneAndUpdate({ _id: id }, update, { returnDocument: 'after' });
  }

  async updateConnection(
    id: ObjectId,
    ownerId: string,
    connectionId: string,
    kind: AgentKind,
  ): Promise<ConversationDoc | null> {
    return this.collection.findOneAndUpdate(
      { _id: id, ownerId },
      { $set: { connectionId, kind, cursorAgentId: null, updatedAt: new Date() } },
      { returnDocument: 'after' },
    );
  }

  async deleteOwned(id: string, ownerId: string): Promise<ConversationDoc | null> {
    if (!ObjectId.isValid(id)) return null;
    return this.collection.findOneAndDelete({ _id: new ObjectId(id), ownerId });
  }
}

export function conversationTitle(doc: ConversationDoc): string {
  const first = doc.messages.find((message) => message.role === 'user');
  return first?.content.trim().slice(0, 48) ?? '';
}

export function toConversationListItem(doc: ConversationDoc): ConversationListItem {
  return {
    id: doc._id.toHexString(),
    ownerId: doc.ownerId,
    flowId: doc.flowId,
    connectionId: doc.connectionId,
    kind: doc.kind,
    title: conversationTitle(doc),
    messageCount: doc.messages.length,
    usage: doc.usage ?? null,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export function toConversationDto(doc: ConversationDoc): Conversation {
  return {
    ...toConversationListItem(doc),
    messages: doc.messages.map((message): ConversationMessage => ({
      id: message.id,
      role: message.role,
      content: message.content,
      thinking: message.thinking ?? null,
      thinkingDurationMs: message.thinkingDurationMs ?? null,
      createdAt: message.createdAt.toISOString(),
    })),
  };
}

export function newMessage(
  role: ConversationRole,
  content: string,
  extra?: {
    thinking?: string | null;
    thinkingSignature?: string | null;
    thinkingDurationMs?: number | null;
  },
): ConversationMessageDoc {
  return {
    id: new ObjectId().toHexString(),
    role,
    content,
    thinking: extra?.thinking ?? null,
    thinkingSignature: extra?.thinkingSignature ?? null,
    thinkingDurationMs: extra?.thinkingDurationMs ?? null,
    createdAt: new Date(),
  };
}

export function toChatHistory(messages: ConversationMessageDoc[]): Array<{
  role: ConversationRole;
  content: string;
  thinking: string | null;
  thinkingSignature: string | null;
}> {
  return messages.map((message) => ({
    role: message.role,
    content: message.content,
    thinking: message.thinking ?? null,
    thinkingSignature: message.thinkingSignature ?? null,
  }));
}
