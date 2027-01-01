import { z } from 'zod';
import {
  emptyFlowDataSettings,
  FlowDataSettings,
  FlowEntity,
  type FlowDraft,
} from './flow-data.js';
import { FlowFilter } from './flow-filter.js';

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
    data: emptyFlowDataSettings(),
    visualization: { description: '', schema: null },
  };
}

/** Накладывает локальный черновик на сохранённый Flow. */
export function applyFlowDraft(flow: Flow, draft: FlowDraft | null | undefined): Flow {
  if (!draft) return flow;
  return {
    ...flow,
    settings: {
      ...flow.settings,
      data: draft.data ?? flow.settings.data,
    },
    instructions: draft.instructions ?? flow.instructions,
  };
}

/** Черновик меняет сохранённый слой данных или инструкции. */
export function isFlowDraftDirty(flow: Flow, draft: FlowDraft | null | undefined): boolean {
  if (!draft) return false;
  const next = applyFlowDraft(flow, draft);
  return (
    JSON.stringify(next.settings.data) !== JSON.stringify(flow.settings.data) ||
    next.instructions !== flow.instructions
  );
}

/** Читает настройки Flow и отбрасывает слой данных, если он не проходит схему. */
export function normalizeFlowSettings(value: unknown): FlowSettings {
  const parsed = FlowSettings.safeParse(value);
  if (parsed.success) return parsed.data;

  const empty = emptyFlowSettings();
  if (!value || typeof value !== 'object') return empty;

  const raw = value as {
    data?: { description?: unknown; entity?: unknown; binds?: unknown; filter?: unknown };
    visualization?: { description?: unknown; schema?: unknown };
  };
  const dataDescription = raw.data?.description;
  const visualizationDescription = raw.visualization?.description;
  const visualizationSchema = raw.visualization?.schema;
  const entity = FlowEntity.nullable().safeParse(raw.data?.entity ?? null);
  const binds = FlowDataSettings.shape.binds.safeParse(raw.data?.binds ?? []);
  const filter = FlowFilter.nullable().safeParse(raw.data?.filter ?? null);

  return {
    data: {
      description: typeof dataDescription === 'string' ? dataDescription : '',
      entity: entity.success ? entity.data : null,
      binds: binds.success ? binds.data : [],
      filter: filter.success ? filter.data : null,
    },
    visualization: {
      description: typeof visualizationDescription === 'string' ? visualizationDescription : '',
      schema:
        visualizationSchema &&
        typeof visualizationSchema === 'object' &&
        !Array.isArray(visualizationSchema)
          ? (visualizationSchema as Record<string, unknown>)
          : null,
    },
  };
}
