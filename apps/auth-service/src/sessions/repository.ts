import { createHash, randomBytes } from 'node:crypto';
import { ObjectId, type Collection, type Db } from 'mongodb';

export const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export interface SessionDoc {
  _id: ObjectId;
  userId: ObjectId;
  /** В БД хранится только sha256 от refresh-токена. */
  tokenHash: string;
  userAgent: string | null;
  createdAt: Date;
  lastUsedAt: Date;
  expiresAt: Date;
  revokedAt: Date | null;
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export class SessionsRepository {
  private readonly collection: Collection<SessionDoc>;

  constructor(db: Db) {
    this.collection = db.collection<SessionDoc>('sessions');
  }

  async ensureIndexes(): Promise<void> {
    await this.collection.createIndexes([
      { key: { tokenHash: 1 }, unique: true },
      { key: { userId: 1 } },
      { key: { expiresAt: 1 }, expireAfterSeconds: 0 },
    ]);
  }

  async create(
    userId: ObjectId,
    userAgent: string | null,
  ): Promise<{ session: SessionDoc; refreshToken: string }> {
    const refreshToken = randomBytes(32).toString('base64url');
    const now = new Date();
    const session: SessionDoc = {
      _id: new ObjectId(),
      userId,
      tokenHash: hashToken(refreshToken),
      userAgent,
      createdAt: now,
      lastUsedAt: now,
      expiresAt: new Date(now.getTime() + REFRESH_TOKEN_TTL_MS),
      revokedAt: null,
    };
    await this.collection.insertOne(session);
    return { session, refreshToken };
  }

  /** Находит активную сессию по refresh-токену и продлевает её (скользящее окно). */
  async touchByRefreshToken(refreshToken: string): Promise<SessionDoc | null> {
    const now = new Date();
    return this.collection.findOneAndUpdate(
      { tokenHash: hashToken(refreshToken), revokedAt: null, expiresAt: { $gt: now } },
      { $set: { lastUsedAt: now, expiresAt: new Date(now.getTime() + REFRESH_TOKEN_TTL_MS) } },
      { returnDocument: 'after' },
    );
  }

  async isActive(sessionId: string): Promise<boolean> {
    if (!ObjectId.isValid(sessionId)) return false;
    const count = await this.collection.countDocuments(
      { _id: new ObjectId(sessionId), revokedAt: null, expiresAt: { $gt: new Date() } },
      { limit: 1 },
    );
    return count > 0;
  }

  async revokeByRefreshToken(refreshToken: string): Promise<void> {
    await this.collection.updateOne(
      { tokenHash: hashToken(refreshToken), revokedAt: null },
      { $set: { revokedAt: new Date() } },
    );
  }
}
