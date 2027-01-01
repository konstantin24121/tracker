import type { FlowEntityBind } from '@tacker/shared';
import type { StoredGitLabMergeRequest, StoredGitLabPipeline } from '../storage/localDb.js';

interface TrieNode {
  next: Map<string, TrieNode>;
  ids: string[];
}

export interface FlowBindIndex {
  mergeRequestsFor: (bind: FlowEntityBind, entityId: string) => StoredGitLabMergeRequest[];
  latestPipelinesFor: (mergeRequests: StoredGitLabMergeRequest[]) => StoredGitLabPipeline[];
}

function emptyTrie(): TrieNode {
  return { next: new Map(), ids: [] };
}

function isAlphaNum(value: string): boolean {
  return /^[A-Za-z0-9]$/.test(value);
}

function isDigit(value: string): boolean {
  return value >= '0' && value <= '9';
}

function readField(record: Record<string, unknown>, field: string): string {
  const value = field.split('.').reduce<unknown>((current, part) => {
    if (!current || typeof current !== 'object') return undefined;
    return (current as Record<string, unknown>)[part];
  }, record);
  return typeof value === 'string' ? value : '';
}

function insertId(root: TrieNode, entityId: string): void {
  const needle = entityId.toLowerCase();
  if (!needle) return;
  let node = root;
  for (const char of needle) {
    const next = node.next.get(char) ?? emptyTrie();
    node.next.set(char, next);
    node = next;
  }
  if (!node.ids.includes(entityId)) node.ids.push(entityId);
}

function matchedEntityIds(haystack: string, root: TrieNode): string[] {
  const text = haystack.toLowerCase();
  const found = new Set<string>();
  for (let start = 0; start < text.length; start += 1) {
    if (start > 0 && isAlphaNum(text[start - 1] ?? '')) continue;
    let node: TrieNode | undefined = root;
    for (let end = start; end < text.length; end += 1) {
      node = node.next.get(text[end] ?? '');
      if (!node) break;
      if (node.ids.length === 0) continue;
      const next = text[end + 1];
      if (next !== undefined && isDigit(next)) continue;
      for (const id of node.ids) found.add(id);
    }
  }
  return [...found];
}

function containsLiteral(haystack: string, needle: string): boolean {
  if (!needle) return false;
  return haystack.toLowerCase().includes(needle.toLowerCase());
}

function pipelineRefKey(projectId: string, ref: string): string {
  return `${projectId}\0${ref}`;
}

function pipelineMergeRequestKey(projectId: string, iid: string): string {
  return `${projectId}\0${iid}`;
}

function mergeRequestIidFromRef(ref: string): string | null {
  const match = /\/merge-requests\/([^/]+)\//.exec(ref);
  return match?.[1] ?? null;
}

function addPipeline(
  index: Map<string, StoredGitLabPipeline[]>,
  key: string,
  pipeline: StoredGitLabPipeline,
): void {
  const list = index.get(key);
  if (list) list.push(pipeline);
  else index.set(key, [pipeline]);
}

function latestPipeline(
  candidates: StoredGitLabPipeline[],
): StoredGitLabPipeline | undefined {
  if (candidates.length === 0) return undefined;
  return [...candidates].sort((left, right) =>
    (right.updatedAt ?? '').localeCompare(left.updatedAt ?? ''),
  )[0];
}

function bindIndexKey(bind: FlowEntityBind): string {
  return `${bind.source}:${bind.kind}:${bind.match.field}:${
    typeof bind.match.contains === 'string' ? bind.match.contains : '$entity.id'
  }`;
}

/** Индекс совпадений: сущность сразу получает свои MR и пайплайны без обхода всего снимка. */
export function buildFlowBindIndex(
  binds: FlowEntityBind[],
  entityIds: string[],
  snapshot: {
    mergeRequests: StoredGitLabMergeRequest[];
    pipelines: StoredGitLabPipeline[];
  },
): FlowBindIndex {
  const mergeRequestsByBind = new Map<string, Map<string, StoredGitLabMergeRequest[]>>();
  const literalMergeRequests = new Map<string, StoredGitLabMergeRequest[]>();

  for (const bind of binds) {
    if (bind.source !== 'gitlab' || bind.kind !== 'merge_request') continue;
    const key = bindIndexKey(bind);
    if (typeof bind.match.contains === 'string') {
      const needle = bind.match.contains;
      literalMergeRequests.set(
        key,
        snapshot.mergeRequests.filter((mergeRequest) =>
          containsLiteral(
            readField(mergeRequest as unknown as Record<string, unknown>, bind.match.field),
            needle,
          ),
        ),
      );
      continue;
    }

    const trie = emptyTrie();
    for (const entityId of entityIds) insertId(trie, entityId);
    const byEntity = new Map<string, StoredGitLabMergeRequest[]>();
    for (const mergeRequest of snapshot.mergeRequests) {
      const haystack = readField(
        mergeRequest as unknown as Record<string, unknown>,
        bind.match.field,
      );
      for (const entityId of matchedEntityIds(haystack, trie)) {
        const list = byEntity.get(entityId);
        if (list) list.push(mergeRequest);
        else byEntity.set(entityId, [mergeRequest]);
      }
    }
    mergeRequestsByBind.set(key, byEntity);
  }

  const pipelinesByRef = new Map<string, StoredGitLabPipeline[]>();
  const pipelinesByMergeRequest = new Map<string, StoredGitLabPipeline[]>();
  for (const pipeline of snapshot.pipelines) {
    const ref = pipeline.ref ?? '';
    if (ref) addPipeline(pipelinesByRef, pipelineRefKey(pipeline.projectId, ref), pipeline);
    const iid = mergeRequestIidFromRef(ref);
    if (iid) {
      addPipeline(
        pipelinesByMergeRequest,
        pipelineMergeRequestKey(pipeline.projectId, iid),
        pipeline,
      );
    }
  }

  return {
    mergeRequestsFor(bind, entityId) {
      const key = bindIndexKey(bind);
      if (typeof bind.match.contains === 'string') {
        return literalMergeRequests.get(key) ?? [];
      }
      return mergeRequestsByBind.get(key)?.get(entityId) ?? [];
    },
    latestPipelinesFor(mergeRequests) {
      const latestByMergeRequest = new Map<string, StoredGitLabPipeline>();
      for (const mergeRequest of mergeRequests) {
        const candidates = new Map<string, StoredGitLabPipeline>();
        if (mergeRequest.sourceBranch) {
          for (const pipeline of pipelinesByRef.get(
            pipelineRefKey(mergeRequest.projectId, mergeRequest.sourceBranch),
          ) ?? []) {
            candidates.set(pipeline.id, pipeline);
          }
        }
        for (const pipeline of pipelinesByMergeRequest.get(
          pipelineMergeRequestKey(mergeRequest.projectId, mergeRequest.iid),
        ) ?? []) {
          candidates.set(pipeline.id, pipeline);
        }
        const latest = latestPipeline([...candidates.values()]);
        if (latest) latestByMergeRequest.set(mergeRequest.id, latest);
      }
      return [...latestByMergeRequest.values()];
    },
  };
}
