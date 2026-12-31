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

/** Настройки слоя данных: человеческое описание и правило, которое исполняет приложение. */
export const FlowDataSettings = z.object({
  description: z.string(),
  entity: z.record(z.string(), z.unknown()).nullable(),
  filter: z.record(z.string(), z.unknown()).nullable(),
});
export type FlowDataSettings = z.infer<typeof FlowDataSettings>;

/** Настройки слоя визуализации: человеческое описание вида и схема UI. */
export const FlowVisualizationSettings = z.object({
  description: z.string(),
  schema: z.record(z.string(), z.unknown()).nullable(),
});
export type FlowVisualizationSettings = z.infer<typeof FlowVisualizationSettings>;

export const FlowSettings = z.object({
  data: FlowDataSettings,
  visualization: FlowVisualizationSettings,
});
export type FlowSettings = z.infer<typeof FlowSettings>;

export const Flow = z.object({
  id: z.string(),
  ownerId: z.string(),
  title: z.string(),
  status: FlowStatus,
  settings: FlowSettings,
  instructions: z.string(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Flow = z.infer<typeof Flow>;

export function emptyFlowSettings(): FlowSettings {
  return {
    data: { description: '', entity: null, filter: null },
    visualization: { description: '', schema: null },
  };
}
