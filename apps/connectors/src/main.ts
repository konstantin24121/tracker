import { connectMongo } from '@tacker/service-kit';
import { buildApp } from './app.js';
import { readConfig } from './config.js';

const config = readConfig();
const mongo = await connectMongo(config.MONGO_URL);
const app = await buildApp(config, mongo.db);

if (!config.jiraOauthConfigured) {
  app.log.warn(
    'Jira OAuth не настроен: заполните ATLASSIAN_CLIENT_ID и ATLASSIAN_CLIENT_SECRET в .env',
  );
}

const shutdown = async () => {
  await app.close();
  await mongo.close();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

await app.listen({ port: config.CONNECTORS_PORT, host: config.HOST });
