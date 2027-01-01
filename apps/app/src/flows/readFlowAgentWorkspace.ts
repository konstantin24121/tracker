import {
  ApiRoutes,
  ConnectionsCatalogResponse,
  FLOW_SOURCE_CATALOG,
  SourceKind,
  type FlowAgentWorkspace,
  type FlowAgentWorkspaceSource,
  type FlowSourceRecordKind,
} from '@tacker/shared';
import { apiRequest } from '../api/client.js';
import {
  countStoredGitLabBranches,
  countStoredGitLabMergeRequests,
  countStoredGitLabPipelines,
  countStoredGitLabProjects,
  countStoredJiraIssues,
  countStoredSlackChannels,
  countStoredSlackMessages,
} from '../storage/localDb.js';

async function hasRecords(
  source: SourceKind,
  kind: FlowSourceRecordKind,
  connectionId: string,
): Promise<boolean> {
  if (source === 'jira' && kind === 'issue') return (await countStoredJiraIssues(connectionId)) > 0;
  if (source === 'gitlab' && kind === 'project') {
    return (await countStoredGitLabProjects(connectionId)) > 0;
  }
  if (source === 'gitlab' && kind === 'branch') {
    return (await countStoredGitLabBranches(connectionId)) > 0;
  }
  if (source === 'gitlab' && kind === 'merge_request') {
    return (await countStoredGitLabMergeRequests(connectionId)) > 0;
  }
  if (source === 'gitlab' && kind === 'pipeline') {
    return (await countStoredGitLabPipelines(connectionId)) > 0;
  }
  if (source === 'slack' && kind === 'channel') {
    return (await countStoredSlackChannels(connectionId)) > 0;
  }
  if (source === 'slack' && kind === 'message') {
    return (await countStoredSlackMessages(connectionId)) > 0;
  }
  return false;
}

async function readSourceWorkspace(
  source: SourceKind,
  connectionId: string | null,
): Promise<FlowAgentWorkspaceSource> {
  const kinds = FLOW_SOURCE_CATALOG.filter((item) => item.source === source);
  if (!connectionId) {
    return {
      source,
      connected: false,
      records: kinds.map((item) => ({ kind: item.kind, synced: false })),
    };
  }

  const records = await Promise.all(
    kinds.map(async (item) => ({
      kind: item.kind,
      synced: await hasRecords(source, item.kind, connectionId),
    })),
  );
  return { source, connected: true, records };
}

/** Собирает схему подключённых источников. Сами записи снимка в чат не попадают. */
export async function readFlowAgentWorkspace(): Promise<FlowAgentWorkspace> {
  const catalog = await apiRequest(ApiRoutes.connections.catalog, ConnectionsCatalogResponse);
  const sources = await Promise.all(
    SourceKind.options.map((source) => {
      const connection = catalog.items.find((item) => item.kind === source)?.connection ?? null;
      const connectionId = connection?.status === 'active' ? connection.id : null;
      return readSourceWorkspace(source, connectionId);
    }),
  );
  return { sources };
}
