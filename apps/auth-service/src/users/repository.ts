import { ObjectId, type Collection, type Db } from 'mongodb';
import type { User } from '@tacker/shared';

export interface UserDoc {
  _id: ObjectId;
  googleSub: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  createdAt: Date;
  updatedAt: Date;
  lastLoginAt: Date;
}

export interface GoogleProfile {
  sub: string;
  email: string;
  name: string;
  picture: string | null;
}

export class UsersRepository {
  private readonly collection: Collection<UserDoc>;

  constructor(db: Db) {
    this.collection = db.collection<UserDoc>('users');
  }

  async ensureIndexes(): Promise<void> {
    await this.collection.createIndexes([
      { key: { googleSub: 1 }, unique: true },
      { key: { email: 1 }, unique: true },
    ]);
  }

  async upsertFromGoogle(profile: GoogleProfile): Promise<UserDoc> {
    const now = new Date();
    const doc = await this.collection.findOneAndUpdate(
      { googleSub: profile.sub },
      {
        $set: {
          email: profile.email.toLowerCase(),
          name: profile.name,
          avatarUrl: profile.picture,
          updatedAt: now,
          lastLoginAt: now,
        },
        $setOnInsert: { googleSub: profile.sub, createdAt: now },
      },
      { upsert: true, returnDocument: 'after' },
    );
    if (!doc) throw new Error('Не удалось сохранить пользователя');
    return doc;
  }

  async findById(id: string): Promise<UserDoc | null> {
    if (!ObjectId.isValid(id)) return null;
    return this.collection.findOne({ _id: new ObjectId(id) });
  }
}

export function toUserDto(doc: UserDoc): User {
  return {
    id: doc._id.toHexString(),
    email: doc.email,
    name: doc.name,
    avatarUrl: doc.avatarUrl,
    createdAt: doc.createdAt.toISOString(),
  };
}
