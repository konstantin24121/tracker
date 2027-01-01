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

/** Поля merge request GitLab в локальном снимке. */
export const GitLabMergeRequestField = z.enum([
  'id',
  'iid',
  'projectId',
  'projectPath',
  'title',
  'state',
  'sourceBranch',
  'targetBranch',
  'author',
  'assignees',
  'reviewers',
  'updatedAt',
  'url',
]);
export type GitLabMergeRequestField = z.infer<typeof GitLabMergeRequestField>;

/** Поля пайплайна GitLab в локальном снимке. */
export const GitLabPipelineField = z.enum([
  'id',
  'projectId',
  'projectPath',
  'sha',
  'ref',
  'status',
  'source',
  'updatedAt',
  'url',
]);
export type GitLabPipelineField = z.infer<typeof GitLabPipelineField>;

/** Поля проекта GitLab в локальном снимке. */
export const GitLabProjectField = z.enum([
  'id',
  'name',
  'pathWithNamespace',
  'description',
  'defaultBranch',
  'visibility',
  'lastActivityAt',
  'url',
]);
export type GitLabProjectField = z.infer<typeof GitLabProjectField>;

/** Поля ветки GitLab в локальном снимке. */
export const GitLabBranchField = z.enum([
  'name',
  'projectId',
  'projectPath',
  'default',
  'protected',
  'merged',
  'commitSha',
  'commitTitle',
  'committedAt',
  'url',
]);
export type GitLabBranchField = z.infer<typeof GitLabBranchField>;

/** Поля канала Slack в локальном снимке. */
export const SlackChannelField = z.enum([
  'id',
  'name',
  'isPrivate',
  'isIm',
  'isMpim',
  'memberCount',
  'updatedAt',
  'url',
]);
export type SlackChannelField = z.infer<typeof SlackChannelField>;

/** Поля сообщения Slack в локальном снимке. */
export const SlackMessageField = z.enum([
  'id',
  'channelId',
  'channelName',
  'ts',
  'threadTs',
  'userId',
  'user',
  'text',
  'replyCount',
  'updatedAt',
  'url',
  'linkedUrls',
]);
export type SlackMessageField = z.infer<typeof SlackMessageField>;

/** Ссылка на идентификатор текущей сущности в правиле привязки. */
export const FlowEntityBindRef = z.object({
  $ref: z.literal('entity.id'),
});
export type FlowEntityBindRef = z.infer<typeof FlowEntityBindRef>;

/** Как найти записи источника для уже собранной сущности. */
export const FlowEntityBindMatch = z.object({
  field: z.string().min(1).max(64),
  contains: z.union([z.string().min(1).max(200), FlowEntityBindRef]),
});
export type FlowEntityBindMatch = z.infer<typeof FlowEntityBindMatch>;

/** Правило привязки записей источника к сущности. */
export const FlowEntityBind = z.object({
  source: SourceKind,
  kind: FlowSourceRecordKind,
  match: FlowEntityBindMatch,
});
export type FlowEntityBind = z.infer<typeof FlowEntityBind>;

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

/** Настройки слоя данных: человеческое описание, сущность, привязка и правило отбора. */
export const FlowDataSettings = z.object({
  description: z.string().default(''),
  entity: FlowEntity.nullable().default(null),
  /** Правила, по которым к сущности крепятся записи других источников. */
  binds: z.array(FlowEntityBind).max(8).default([]),
  /** `null`: в набор входят все локальные записи источников сущности. */
  filter: FlowFilterSettings.default(null),
});
export type FlowDataSettings = z.infer<typeof FlowDataSettings>;

export function emptyFlowDataSettings(): FlowDataSettings {
  return { description: '', entity: null, binds: [], filter: null };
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

export const DEFAULT_GITLAB_MR_BIND: FlowEntityBind = {
  source: 'gitlab',
  kind: 'merge_request',
  match: { field: 'title', contains: { $ref: 'entity.id' } },
};

/** Как слой данных умеет пользоваться записью локального снимка. */
export type FlowSourceUsage = 'entity' | 'bind' | 'attach';

/** Описание одного типа записи источника для сборки набора и инструкций агента. */
export interface FlowSourceCatalogItem {
  source: SourceKind;
  kind: FlowSourceRecordKind;
  idField: string;
  fields: readonly string[];
  assemblable: boolean;
  usages: readonly FlowSourceUsage[];
  defaultBind?: FlowEntityBind;
  attachAfter?: { source: SourceKind; kind: FlowSourceRecordKind };
}

/**
 * Каталог локальных записей источников.
 * Инструкции агента читают его вместе с тем, что пользователь подключил и синхронизировал.
 */
export const FLOW_SOURCE_CATALOG: readonly FlowSourceCatalogItem[] = [
  {
    source: 'jira',
    kind: 'issue',
    idField: 'key',
    fields: JiraIssueField.options,
    assemblable: true,
    usages: ['entity'],
  },
  {
    source: 'gitlab',
    kind: 'project',
    idField: 'id',
    fields: GitLabProjectField.options,
    assemblable: false,
    usages: [],
  },
  {
    source: 'gitlab',
    kind: 'branch',
    idField: 'name',
    fields: GitLabBranchField.options,
    assemblable: false,
    usages: [],
  },
  {
    source: 'gitlab',
    kind: 'merge_request',
    idField: 'iid',
    fields: GitLabMergeRequestField.options,
    assemblable: true,
    usages: ['bind'],
    defaultBind: DEFAULT_GITLAB_MR_BIND,
  },
  {
    source: 'gitlab',
    kind: 'pipeline',
    idField: 'id',
    fields: GitLabPipelineField.options,
    assemblable: true,
    usages: ['attach'],
    attachAfter: { source: 'gitlab', kind: 'merge_request' },
  },
  {
    source: 'slack',
    kind: 'channel',
    idField: 'id',
    fields: SlackChannelField.options,
    assemblable: false,
    usages: [],
  },
  {
    source: 'slack',
    kind: 'message',
    idField: 'id',
    fields: SlackMessageField.options,
    assemblable: false,
    usages: [],
  },
];

export function flowSourceCatalogKey(source: string, kind: string): string {
  return `${source}:${kind}`;
}

export function flowSourceCatalogItem(
  source: string,
  kind: string,
): FlowSourceCatalogItem | undefined {
  return FLOW_SOURCE_CATALOG.find((item) => item.source === source && item.kind === kind);
}

/** Привязки слоя данных. Пустой список с источником merge request получает правило по ключу в названии. */
export function resolveFlowBinds(data: Pick<FlowDataSettings, 'entity' | 'binds'>): FlowEntityBind[] {
  const entity = data.entity;
  if (!entity) return [];
  if (data.binds.length > 0) return data.binds;
  const wantsMergeRequests = entity.sources.some(
    (item) => item.source === 'gitlab' && item.kind === 'merge_request',
  );
  return wantsMergeRequests ? [DEFAULT_GITLAB_MR_BIND] : [];
}

/** Все поля каталога для источников, привязок и записей, которые сборка добавляет сама. */
export function flowDatasetFields(entity: FlowEntity, binds: FlowEntityBind[]): FlowEntityField[] {
  const items: FlowSourceCatalogItem[] = [];
  const seen = new Set<string>();
  const add = (source: string, kind: string) => {
    const key = flowSourceCatalogKey(source, kind);
    if (seen.has(key)) return;
    const item = flowSourceCatalogItem(source, kind);
    if (!item?.assemblable) return;
    seen.add(key);
    items.push(item);
  };

  for (const source of entity.sources) add(source.source, source.kind);
  for (const bind of binds) {
    add(bind.source, bind.kind);
    for (const attached of FLOW_SOURCE_CATALOG) {
      if (attached.attachAfter?.source === bind.source && attached.attachAfter.kind === bind.kind) {
        add(attached.source, attached.kind);
      }
    }
  }

  return items.flatMap((item) =>
    item.fields.map((field) => ({
      key: `${item.kind}.${field}`,
      title: `${item.kind}.${field}`,
      source: item.source,
      kind: item.kind,
      field,
    })),
  );
}

/** Каталог полей локального снимка, с которыми умеет работать сборка набора. */
export const FLOW_SOURCE_FIELDS: Record<string, readonly string[]> = Object.fromEntries(
  FLOW_SOURCE_CATALOG.filter((item) => item.assemblable).map((item) => [
    flowSourceCatalogKey(item.source, item.kind),
    item.fields,
  ]),
);
