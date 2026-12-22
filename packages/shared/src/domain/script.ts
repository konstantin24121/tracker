import { z } from 'zod';

export const FlowScriptStatus = z.enum(['draft', 'validated', 'active', 'superseded', 'rejected']);
export type FlowScriptStatus = z.infer<typeof FlowScriptStatus>;

/** Версия сгенерированного агентом кода флоу (сбор данных + проверки этапов). */
export const FlowScript = z.object({
  id: z.string(),
  flowId: z.string(),
  version: z.number().int().positive(),
  status: FlowScriptStatus,
  codeHash: z.string(),
  /** Идентификаторы проверок, которые экспортирует скрипт. */
  checkIds: z.array(z.string()),
  createdAt: z.iso.datetime(),
});
export type FlowScript = z.infer<typeof FlowScript>;

export const SyncRunStatus = z.enum(['running', 'succeeded', 'failed']);
export type SyncRunStatus = z.infer<typeof SyncRunStatus>;

export const SyncRun = z.object({
  id: z.string(),
  flowId: z.string(),
  scriptVersion: z.number().int(),
  status: SyncRunStatus,
  startedAt: z.iso.datetime(),
  finishedAt: z.iso.datetime().nullable(),
  error: z.string().nullable(),
});
export type SyncRun = z.infer<typeof SyncRun>;
