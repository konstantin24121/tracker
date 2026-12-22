import { MongoClient, type Db } from 'mongodb';

export interface MongoHandle {
  client: MongoClient;
  db: Db;
  close(): Promise<void>;
}

/** Каждый сервис владеет своей БД; имя берётся из URL, либо задаётся явно. */
export async function connectMongo(url: string, dbName?: string): Promise<MongoHandle> {
  const client = new MongoClient(url, { serverSelectionTimeoutMS: 5_000 });
  await client.connect();
  const db = client.db(dbName);
  return { client, db, close: () => client.close() };
}
