import type { Collection, Db } from 'mongodb';
import {
  normalizeUserMatchProfile,
  type UserMatchProfile,
  type UserMatches,
} from '@tacker/shared';

export interface UserMatchesDoc {
  userId: string;
  type: 'users';
  matches: unknown[];
}

const EMPTY_MATCHES: UserMatches = { type: 'users', matches: [] };

function readProfiles(matches: unknown[]): UserMatchProfile[] {
  return matches
    .map((item) => normalizeUserMatchProfile(item))
    .filter((item): item is UserMatchProfile => item !== null);
}

export class UserMatchesRepository {
  private readonly collection: Collection<UserMatchesDoc>;

  constructor(db: Db) {
    this.collection = db.collection<UserMatchesDoc>('user_matches');
  }

  async ensureIndexes(): Promise<void> {
    await this.collection.createIndex({ userId: 1, type: 1 }, { unique: true });
  }

  async findUsers(userId: string): Promise<UserMatches> {
    const doc = await this.collection.findOne({ userId, type: 'users' });
    if (!doc) return EMPTY_MATCHES;
    const matches = readProfiles(doc.matches);
    const migrated = doc.matches.some(
      (item) => !item || typeof item !== 'object' || !('accounts' in item),
    );
    if (migrated) await this.replaceUsers(userId, matches);
    return { type: 'users', matches };
  }

  async replaceUsers(userId: string, matches: UserMatchProfile[]): Promise<UserMatches> {
    await this.collection.updateOne(
      { userId, type: 'users' },
      { $set: { matches }, $setOnInsert: { userId, type: 'users' } },
      { upsert: true },
    );
    return { type: 'users', matches };
  }
}
