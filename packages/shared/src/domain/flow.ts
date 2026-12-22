import { z } from 'zod';

/** Требование этапа: человеческое описание + ссылка на сгенерированную агентом проверку. */
export const Requirement = z.object({
  key: z.string(),
  title: z.string(),
  description: z.string(),
  checkId: z.string().nullable(),
});
export type Requirement = z.infer<typeof Requirement>;

export const Stage = z.object({
  key: z.string(),
  title: z.string(),
  description: z.string(),
  /** Условие нахождения задачи на этапе (проверка по состоянию источников). */
  matchCheckId: z.string().nullable(),
  requirements: z.array(Requirement),
});
export type Stage = z.infer<typeof Stage>;

export const FlowStatus = z.enum(['draft', 'active', 'paused']);
export type FlowStatus = z.infer<typeof FlowStatus>;

export const Flow = z.object({
  id: z.string(),
  ownerId: z.string(),
  name: z.string(),
  status: FlowStatus,
  connectionIds: z.array(z.string()),
  stages: z.array(Stage),
  syncIntervalMinutes: z.number().int().positive(),
  /** Версия активного скрипта флоу (см. FlowScript). */
  activeScriptVersion: z.number().int().nullable(),
  /** Описание представления, сформированное агентом по пожеланиям пользователя. */
  view: z.record(z.string(), z.unknown()).nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Flow = z.infer<typeof Flow>;
