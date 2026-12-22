import { mkdirSync } from 'node:fs';
import { createConnection } from 'node:net';
import { resolve } from 'node:path';
import { MongoMemoryServer } from 'mongodb-memory-server';

const PORT = 27017;
const dbPath = resolve(import.meta.dirname, '..', '.data', 'mongo');

function isPortBusy(port: number): Promise<boolean> {
  return new Promise((done) => {
    const socket = createConnection({ port, host: '127.0.0.1' });
    socket.once('connect', () => {
      socket.destroy();
      done(true);
    });
    socket.once('error', () => done(false));
  });
}

if (await isPortBusy(PORT)) {
  console.log(`[dev-mongo] порт ${PORT} уже занят — используем существующий MongoDB`);
  setInterval(() => {}, 1 << 30);
} else {
  mkdirSync(dbPath, { recursive: true });
  const server = await MongoMemoryServer.create({
    instance: { port: PORT, ip: '127.0.0.1', dbPath, storageEngine: 'wiredTiger' },
  });
  console.log(`[dev-mongo] MongoDB запущен: ${server.getUri()} (данные: ${dbPath})`);

  const shutdown = async () => {
    await server.stop({ doCleanup: false });
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
