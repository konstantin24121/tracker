import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { z } from 'zod';

let envLoaded = false;

/** Загружает ближайший `.env` вверх по дереву от cwd. Уже заданные переменные окружения не перезаписываются. */
export function loadDotEnv(startDir = process.cwd()): void {
  if (envLoaded) return;
  envLoaded = true;

  let dir = startDir;
  while (true) {
    const candidate = join(dir, '.env');
    if (existsSync(candidate)) {
      process.loadEnvFile(candidate);
      return;
    }
    const parent = dirname(dir);
    if (parent === dir) return;
    dir = parent;
  }
}

export function loadConfig<T extends z.ZodType>(schema: T): z.infer<T> {
  loadDotEnv();
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(`Некорректная конфигурация окружения:\n${issues}`);
  }
  return parsed.data;
}
