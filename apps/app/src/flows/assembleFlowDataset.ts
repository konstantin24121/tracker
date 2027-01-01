import {
  evaluateFlowFilter,
  FLOW_SOURCE_FIELDS,
  FlowFilter,
  type FlowDataSettings,
  type FlowDataset,
  type FlowEntity,
  type FlowEntityConnection,
  type FlowEntityRecord,
  type FlowFilterCurrentUserValue,
  type JiraIssue,
} from '@tacker/shared';
import type { StoredJiraIssue } from '../storage/localDb';

export interface FlowLocalSnapshot {
  jiraIssues: StoredJiraIssue[];
  jiraConnected: boolean;
  currentUser: FlowFilterCurrentUserValue | null;
}

function sourceKey(source: string, kind: string): string {
  return `${source}:${kind}`;
}

function readPath(record: Record<string, unknown>, field: string): unknown {
  return field.split('.').reduce<unknown>((value, part) => {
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

function entityIdFromIssue(entity: FlowEntity, issue: StoredJiraIssue): string {
  const raw = readPath(issueRecord(issue), entity.id.field);
  if (typeof raw === 'string' && raw.trim()) return raw.trim();
  if (typeof raw === 'number') return String(raw);
  return issue.key || issue.id;
}

function fieldsFromIssue(entity: FlowEntity, issue: StoredJiraIssue): Record<string, unknown> {
  const fields: Record<string, unknown> = {};
  for (const field of entity.fields) {
    if (field.source !== 'jira' || field.kind !== 'issue') {
      fields[field.key] = null;
      continue;
    }
    fields[field.key] = readPath(issueRecord(issue), field.field) ?? null;
  }
  return fields;
}

function connectionFromIssue(issue: StoredJiraIssue): FlowEntityConnection {
  return {
    id: issue.id,
    source: 'jira',
    kind: 'issue',
    connectionId: issue.connectionId,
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
        fields: fieldsFromIssue(entity, issue),
      };
    })
    .sort((left, right) => left.id.localeCompare(right.id));
}

function supportsSource(entity: FlowEntity): boolean {
  return entity.sources.every((item) =>
    Boolean(FLOW_SOURCE_FIELDS[sourceKey(item.source, item.kind)]),
  );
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

  const assembled = assembleJiraTasks(entity, snapshot.jiraIssues);
  const issuesById = new Map(snapshot.jiraIssues.map((issue) => [issue.id, issue]));
  const records = assembled.filter((record) => {
    const issue = record.connections
      .map((connection) => issuesById.get(connection.id))
      .find((item) => item != null);
    return evaluateFlowFilter(parsedFilter.data, {
      fields: record.fields,
      source: (issue ?? {}) as Record<string, unknown>,
      currentUser: snapshot.currentUser,
    });
  });

  return {
    records,
    incomplete: false,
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

export function formatFlowConnection(connection: FlowEntityConnection, issue?: JiraIssue): string {
  if (connection.source === 'jira' && connection.kind === 'issue') {
    return issue?.key ?? connection.id;
  }
  return `${connection.source}:${connection.kind}:${connection.id}`;
}
