import { useMemo } from 'react';
import { flowFilterUsesCurrentUser, type Flow, type FlowFilterCurrentUserValue } from '@tacker/shared';
import {
  useConnectionsCatalog,
  useJiraMyself,
  useStoredJiraIssues,
} from '../connections/useConnections';
import { assembleFlowDataset, type FlowLocalSnapshot } from './assembleFlowDataset.js';

function currentUserFromMyself(myself: {
  accountId: string;
  displayName: string;
  emailAddress: string | null;
  username: string | null;
} | null): FlowFilterCurrentUserValue | null {
  if (!myself) return null;
  return {
    ids: [myself.accountId, myself.username].filter((value): value is string => Boolean(value)),
    names: [myself.displayName, myself.username].filter((value): value is string => Boolean(value)),
    emails: myself.emailAddress ? [myself.emailAddress] : [],
  };
}

export function useFlowDataset(flow: Flow | null) {
  const catalog = useConnectionsCatalog();
  const jiraConnection =
    catalog.data?.items.find((item) => item.kind === 'jira')?.connection ?? null;
  const jiraIssues = useStoredJiraIssues(jiraConnection?.id);
  const needsCurrentUser = flowFilterUsesCurrentUser(flow?.settings.data.filter);
  const myself = useJiraMyself(jiraConnection?.id, Boolean(jiraConnection) && needsCurrentUser);

  const snapshot: FlowLocalSnapshot = useMemo(
    () => ({
      jiraIssues: jiraIssues.data?.issues ?? [],
      jiraConnected: Boolean(jiraConnection),
      currentUser: currentUserFromMyself(myself.data ?? null),
    }),
    [jiraConnection, jiraIssues.data?.issues, myself.data],
  );

  const dataset = useMemo(
    () => (flow ? assembleFlowDataset(flow.settings.data, snapshot) : null),
    [flow, snapshot],
  );

  return {
    dataset,
    issuesById: useMemo(() => {
      const map = new Map(snapshot.jiraIssues.map((issue) => [issue.id, issue]));
      return map;
    }, [snapshot.jiraIssues]),
    loading:
      catalog.isPending ||
      (Boolean(jiraConnection) && jiraIssues.isPending) ||
      (needsCurrentUser && Boolean(jiraConnection) && myself.isPending),
  };
}
