import {
  useConnectionsCatalog,
  useStoredGitLabData,
  useStoredJiraIssues,
  useStoredSlackData,
  useSyncGitLab,
  useSyncJiraIssues,
  useSyncSlack,
} from '../connections/useConnections';
import { ApiError } from '../api/client';

function activeConnectionId(
  items: Array<{ kind: string; connection: { id: string; status: string } | null }> | undefined,
  kind: string,
) {
  const connection = items?.find((item) => item.kind === kind)?.connection;
  return connection?.status === 'active' ? connection.id : undefined;
}

function latestSync(values: Array<string | null | undefined>) {
  return (
    values
      .filter((value): value is string => Boolean(value))
      .sort()
      .at(-1) ?? null
  );
}

export function useFlowDataSync() {
  const catalog = useConnectionsCatalog();
  const items = catalog.data?.items;
  const jiraId = activeConnectionId(items, 'jira');
  const gitlabId = activeConnectionId(items, 'gitlab');
  const slackId = activeConnectionId(items, 'slack');
  const jira = useStoredJiraIssues(jiraId);
  const gitlab = useStoredGitLabData(gitlabId);
  const slack = useStoredSlackData(slackId);
  const syncJira = useSyncJiraIssues(jiraId);
  const syncGitLab = useSyncGitLab(gitlabId);
  const syncSlack = useSyncSlack(slackId);
  const connected = Boolean(jiraId || gitlabId || slackId);
  const syncing = syncJira.isPending || syncGitLab.isPending || syncSlack.isPending;
  const needsApproval = [syncJira.error, syncGitLab.error, syncSlack.error].some(
    (error) => error instanceof ApiError && error.code === 'PERMISSION_REQUIRED',
  );
  const failed = !needsApproval && (syncJira.isError || syncGitLab.isError || syncSlack.isError);
  const lastSync = latestSync([
    jira.data?.meta?.syncedAt,
    gitlab.data?.meta?.syncedAt,
    slack.data?.meta?.syncedAt,
  ]);

  const sync = (approved = false) => {
    if (jiraId) syncJira.mutate(approved);
    if (gitlabId) syncGitLab.mutate(approved);
    if (slackId) syncSlack.mutate(approved);
  };

  return {
    connected,
    lastSync,
    syncing,
    needsApproval,
    failed,
    loading: catalog.isPending,
    sync,
  };
}
