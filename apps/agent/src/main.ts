import { connectMongo } from '@tacker/service-kit';
import { buildApp } from './app.js';
import { readConfig } from './config.js';

const config = readConfig();
const mongo = await connectMongo(config.MONGO_URL);
const app = await buildApp(config, mongo.db);

const shutdown = async () => {
  await app.close();
  await mongo.close();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

await app.listen({ port: config.AGENT_PORT, host: config.HOST });
