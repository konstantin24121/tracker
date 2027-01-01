import {
  evaluateFlowFilter,
  FLOW_SOURCE_FIELDS,
  flowDatasetFields,
  resolveFlowBinds,
  FlowFilter,
  type FlowDataSettings,
  type FlowDataset,
  type FlowEntity,
  type FlowEntityBind,
  type FlowEntityConnection,
  type FlowEntityRecord,
  type FlowFilterCurrentUserValue,
  type GitLabMergeRequest,
  type GitLabPipeline,
  type JiraIssue,
} from '@tacker/shared';
import type {
  StoredGitLabMergeRequest,
  StoredGitLabPipeline,
  StoredJiraIssue,
} from '../storage/localDb';
import { buildFlowBindIndex, type FlowBindIndex } from './flowBindIndex.js';

export interface FlowLocalSnapshot {
  jiraIssues: StoredJiraIssue[];
  jiraConnected: boolean;
  mergeRequests: StoredGitLabMergeRequest[];
  pipelines: StoredGitLabPipeline[];
  gitlabConnected: boolean;
  currentUser: FlowFilterCurrentUserValue | null;
}

interface BoundRecord {
  connection: FlowEntityConnection;
  record: Record<string, unknown>;
}

function sourceKey(source: string, kind: string): string {
  return `${source}:${kind}`;
}

function readPath(record: Record<string, unknown>, field: string): unknown {
  return field.split('.').reduce<unknown>((value, part) => {
    if (Array.isArray(value)) {
      return value.flatMap((item) => {
        if (!item || typeof item !== 'object') return [];
        const next = (item as Record<string, unknown>)[part];
        return next === undefined ? [] : [next];
      });
    }
    if (!value || typeof value !== 'object') return undefined;
    return (value as Record<string, unknown>)[part];
  }, record);
}

function displayValue(value: unknown): unknown {
  if (value == null) return null;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (typeof value === 'object' && 'displayName' in value) {
    const name = (value as { displayName?: unknown }).displayName;
    return typeof name === 'string' ? name : null;
  }
  return value;
}

function issueRecord(issue: StoredJiraIssue): Record<string, unknown> {
  return issue as unknown as Record<string, unknown>;
}

function mergeRequestRecord(mergeRequest: StoredGitLabMergeRequest): Record<string, unknown> {
  return mergeRequest as unknown as Record<string, unknown>;
}

function pipelineRecord(pipeline: StoredGitLabPipeline): Record<string, unknown> {
  return pipeline as unknown as Record<string, unknown>;
}

function entityIdFromIssue(entity: FlowEntity, issue: StoredJiraIssue): string {
  const raw = readPath(issueRecord(issue), entity.id.field);
  if (typeof raw === 'string' && raw.trim()) return raw.trim();
  if (typeof raw === 'number') return String(raw);
  return issue.key || issue.id;
}

function fieldValues(records: Record<string, unknown>[], field: string): unknown {
  const values = records.map((record) => readPath(record, field) ?? null);
  if (values.length === 0) return null;
  if (values.length === 1) return values[0];
  if (values.every((value) => value == null || Array.isArray(value))) {
    return values.flatMap((value) => (Array.isArray(value) ? value : []));
  }
  return values;
}

function connectionFromIssue(issue: StoredJiraIssue): FlowEntityConnection {
  return {
    id: issue.id,
    source: 'jira',
    kind: 'issue',
    connectionId: issue.connectionId,
  };
}

function connectionFromMergeRequest(mergeRequest: StoredGitLabMergeRequest): FlowEntityConnection {
  return {
    id: mergeRequest.id,
    source: 'gitlab',
    kind: 'merge_request',
    connectionId: mergeRequest.connectionId,
    projectId: mergeRequest.projectId,
  };
}

function connectionFromPipeline(pipeline: StoredGitLabPipeline): FlowEntityConnection {
  return {
    id: pipeline.id,
    source: 'gitlab',
    kind: 'pipeline',
    connectionId: pipeline.connectionId,
    projectId: pipeline.projectId,
  };
}

function assembleJiraTasks(entity: FlowEntity, issues: StoredJiraIssue[]): FlowEntityRecord[] {
  const usedIds = new Set<string>();
  return issues
    .map((issue) => {
      let id = entityIdFromIssue(entity, issue);
      if (usedIds.has(id)) id = `${id}:${issue.id}`;
      usedIds.add(id);
      return {
        id,
        connections: [connectionFromIssue(issue)],
        fields: {},
      };
    })
    .sort((left, right) => left.id.localeCompare(right.id));
}

function bindRecords(
  record: FlowEntityRecord,
  binds: FlowEntityBind[],
  index: FlowBindIndex,
): BoundRecord[] {
  const bound: BoundRecord[] = [];
  for (const bind of binds) {
    if (bind.source === 'gitlab' && bind.kind === 'merge_request') {
      for (const mergeRequest of index.mergeRequestsFor(bind, record.id)) {
        bound.push({
          connection: connectionFromMergeRequest(mergeRequest),
          record: mergeRequestRecord(mergeRequest),
        });
      }
    }
  }
  const mergeRequests = bound
    .filter((item) => item.connection.kind === 'merge_request')
    .map((item) => item.record as unknown as StoredGitLabMergeRequest);
  for (const pipeline of index.latestPipelinesFor(mergeRequests)) {
    bound.push({
      connection: connectionFromPipeline(pipeline),
      record: pipelineRecord(pipeline),
    });
  }
  return bound;
}

function fieldsFromBound(
  entity: FlowEntity,
  binds: FlowEntityBind[],
  issue: StoredJiraIssue | undefined,
  bound: BoundRecord[],
): Record<string, unknown> {
  const fields: Record<string, unknown> = {};
  for (const field of flowDatasetFields(entity, binds)) {
    if (field.source === 'jira' && field.kind === 'issue') {
      fields[field.key] = issue ? (readPath(issueRecord(issue), field.field) ?? null) : null;
      continue;
    }
    const records = bound
      .filter((item) => item.connection.source === field.source && item.connection.kind === field.kind)
      .map((item) => item.record);
    fields[field.key] = fieldValues(records, field.field);
  }
  return fields;
}

function supportsSource(entity: FlowEntity): boolean {
  return entity.sources.every((item) =>
    Boolean(FLOW_SOURCE_FIELDS[sourceKey(item.source, item.kind)]),
  );
}

function filterSource(
  issue: StoredJiraIssue | undefined,
  bound: BoundRecord[],
): Record<string, unknown> {
  const mergeRequests = bound
    .filter((item) => item.connection.kind === 'merge_request')
    .map((item) => item.record);
  const pipelines = bound
    .filter((item) => item.connection.kind === 'pipeline')
    .map((item) => item.record);
  return {
    ...(issue ? issueRecord(issue) : {}),
    merge_request: mergeRequests,
    pipeline: pipelines,
    title: mergeRequests.map((item) => item.title),
    state: mergeRequests.map((item) => item.state),
    sourceBranch: mergeRequests.map((item) => item.sourceBranch),
    iid: mergeRequests.map((item) => item.iid),
  };
}

/** Собирает массив сущностей по слою данных и локальному снимку браузера. */
export function assembleFlowDataset(
  data: FlowDataSettings,
  snapshot: FlowLocalSnapshot,
): FlowDataset {
  const entity = data.entity;
  if (!entity) {
    return { records: [], incomplete: false, gap: 'no_entity' };
  }

  if (!supportsSource(entity)) {
    return { records: [], incomplete: true, gap: 'unsupported_source' };
  }

  const usesJiraIssues = entity.sources.some(
    (item) => item.source === 'jira' && item.kind === 'issue',
  );
  if (!usesJiraIssues) {
    return { records: [], incomplete: true, gap: 'unsupported_source' };
  }

  if (!snapshot.jiraConnected) {
    return { records: [], incomplete: true, gap: 'source_missing' };
  }

  if (snapshot.jiraIssues.length === 0) {
    return { records: [], incomplete: true, gap: 'snapshot_empty' };
  }

  const parsedFilter = FlowFilter.nullable().safeParse(data.filter ?? null);
  if (!parsedFilter.success) {
    return { records: [], incomplete: true, gap: 'invalid_filter' };
  }

  const binds = resolveFlowBinds(data);
  const needsGitLab = binds.some((bind) => bind.source === 'gitlab');
  const assembled = assembleJiraTasks(entity, snapshot.jiraIssues);
  const bindIndex = buildFlowBindIndex(
    binds,
    assembled.map((record) => record.id),
    snapshot,
  );
  const issuesById = new Map(snapshot.jiraIssues.map((issue) => [issue.id, issue]));
  const records = assembled
    .map((record) => {
      const issue = record.connections
        .map((connection) => issuesById.get(connection.id))
        .find((item) => item != null);
      const bound = bindRecords(record, binds, bindIndex);
      return {
        record: {
          id: record.id,
          connections: [...record.connections, ...bound.map((item) => item.connection)],
          fields: fieldsFromBound(entity, binds, issue, bound),
        } satisfies FlowEntityRecord,
        source: filterSource(issue, bound),
      };
    })
    .filter((item) =>
      evaluateFlowFilter(parsedFilter.data, {
        fields: item.record.fields,
        source: item.source,
        currentUser: snapshot.currentUser,
      }),
    )
    .map((item) => item.record);

  return {
    records,
    incomplete: needsGitLab && (!snapshot.gitlabConnected || snapshot.mergeRequests.length === 0),
    gap: null,
  };
}

export function formatFlowFieldValue(value: unknown): string {
  const displayed = displayValue(value);
  if (displayed == null || displayed === '') return '—';
  if (
    typeof displayed === 'string' ||
    typeof displayed === 'number' ||
    typeof displayed === 'boolean'
  ) {
    return String(displayed);
  }
  if (Array.isArray(displayed)) {
    const items = displayed.map((item) => formatFlowFieldValue(item)).filter((item) => item !== '—');
    return items.length > 0 ? items.join(', ') : '—';
  }
  return JSON.stringify(displayed);
}

export function formatFlowConnection(
  connection: FlowEntityConnection,
  records?: {
    issue?: JiraIssue;
    mergeRequest?: GitLabMergeRequest;
    pipeline?: GitLabPipeline;
  },
): string {
  if (connection.source === 'jira' && connection.kind === 'issue') {
    return records?.issue?.key ?? connection.id;
  }
  if (connection.source === 'gitlab' && connection.kind === 'merge_request') {
    return records?.mergeRequest ? `!${records.mergeRequest.iid}` : connection.id;
  }
  if (connection.source === 'gitlab' && connection.kind === 'pipeline') {
    return records?.pipeline?.status ?? connection.id;
  }
  return `${connection.source}:${connection.kind}:${connection.id}`;
}
