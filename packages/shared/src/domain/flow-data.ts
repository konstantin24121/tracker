import { z } from 'zod';
import { FlowFilterSettings } from './flow-filter.js';
import { SourceKind } from './source.js';

/** Тип записи источника, которую можно привязать к сущности Flow. */
export const FlowSourceRecordKind = z.enum([
  'issue',
  'project',
  'merge_request',
  'pipeline',
  'branch',
  'channel',
  'message',
]);
export type FlowSourceRecordKind = z.infer<typeof FlowSourceRecordKind>;

/** Поля issue Jira, которые лежат в локальном снимке и доступны сущности. */
export const JiraIssueField = z.enum([
  'id',
  'key',
  'summary',
  'status',
  'assignee',
  'reporter',
  'updatedAt',
  'url',
]);
export type JiraIssueField = z.infer<typeof JiraIssueField>;

export const FlowEntitySource = z.object({
  source: SourceKind,
  kind: FlowSourceRecordKind,
});
export type FlowEntitySource = z.infer<typeof FlowEntitySource>;

/** Откуда сущность берёт свой идентификатор: поле записи источника. */
export const FlowEntityId = z.object({
  source: SourceKind,
  kind: FlowSourceRecordKind,
  field: z.string().min(1).max(64),
});
export type FlowEntityId = z.infer<typeof FlowEntityId>;

/** Поле сущности: имя в наборе и путь к полю локальной записи. */
export const FlowEntityField = z.object({
  key: z.string().min(1).max(64),
  title: z.string().min(1).max(120),
  source: SourceKind,
  kind: FlowSourceRecordKind,
  field: z.string().min(1).max(64),
});
export type FlowEntityField = z.infer<typeof FlowEntityField>;

/**
 * Сущность Flow: единица набора.
 * Пользователь объявляет её словами, агент записывает эту схему в слой данных.
 */
export const FlowEntity = z.object({
  key: z
    .string()
    .min(1)
    .max(64)
    .regex(/^[a-z][a-z0-9_]*$/),
  title: z.string().min(1).max(120),
  description: z.string().max(2_000).default(''),
  id: FlowEntityId,
  sources: z.array(FlowEntitySource).min(1).max(8),
  fields: z.array(FlowEntityField).max(40).default([]),
});
export type FlowEntity = z.infer<typeof FlowEntity>;

/** Ссылка сущности на запись источника. Поля записи читаются из локального снимка. */
export const FlowEntityConnection = z.object({
  id: z.string().min(1),
  source: SourceKind,
  kind: FlowSourceRecordKind,
  connectionId: z.string().min(1),
  projectId: z.string().min(1).optional(),
  channelId: z.string().min(1).optional(),
});
export type FlowEntityConnection = z.infer<typeof FlowEntityConnection>;

/** Собранная запись набора: идентификатор, ссылки и поля, прочитанные по ссылкам. */
export const FlowEntityRecord = z.object({
  id: z.string().min(1),
  connections: z.array(FlowEntityConnection),
  fields: z.record(z.string(), z.unknown()),
});
export type FlowEntityRecord = z.infer<typeof FlowEntityRecord>;

export const FlowDatasetGap = z.enum([
  'no_entity',
  'source_missing',
  'snapshot_empty',
  'unsupported_source',
  'invalid_filter',
]);
export type FlowDatasetGap = z.infer<typeof FlowDatasetGap>;

/** Набор данных Flow после сборки по слою данных. */
export const FlowDataset = z.object({
  records: z.array(FlowEntityRecord),
  incomplete: z.boolean(),
  gap: FlowDatasetGap.nullable(),
});
export type FlowDataset = z.infer<typeof FlowDataset>;

/** Настройки слоя данных: человеческое описание, сущность и правило отбора. */
export const FlowDataSettings = z.object({
  description: z.string().default(''),
  entity: FlowEntity.nullable().default(null),
  /** `null`: в набор входят все локальные записи источников сущности. */
  filter: FlowFilterSettings.default(null),
});
export type FlowDataSettings = z.infer<typeof FlowDataSettings>;

export function emptyFlowDataSettings(): FlowDataSettings {
  return { description: '', entity: null, filter: null };
}

/** Черновик Flow: агент предлагает его в чате, пользователь сохраняет отдельно. */
export const FlowDraft = z.object({
  data: FlowDataSettings.nullable(),
  instructions: z.string().nullable(),
});
export type FlowDraft = z.infer<typeof FlowDraft>;

export function isFlowDraftEmpty(draft: FlowDraft | null | undefined): boolean {
  return !draft || (draft.data == null && draft.instructions == null);
}

/** Каталог полей локального снимка, с которыми умеет работать первая сборка набора. */
export const FLOW_SOURCE_FIELDS: Record<string, readonly string[]> = {
  'jira:issue': JiraIssueField.options,
};
