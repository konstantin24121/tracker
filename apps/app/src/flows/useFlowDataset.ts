import { useMemo } from 'react';
import { flowFilterUsesCurrentUser, type Flow, type FlowFilterCurrentUserValue } from '@tacker/shared';
import {
  useConnectionsCatalog,
  useGitLabMyself,
  useJiraMyself,
  useStoredGitLabData,
  useStoredJiraIssues,
} from '../connections/useConnections';
import { assembleFlowDataset, type FlowLocalSnapshot } from './assembleFlowDataset.js';

function currentUserFromSources(
  jira: {
    accountId: string;
    displayName: string;
    emailAddress: string | null;
    username: string | null;
  } | null,
  gitlab: {
    id: string;
    username: string;
    displayName: string;
    email: string | null;
  } | null,
): FlowFilterCurrentUserValue | null {
  if (!jira && !gitlab) return null;
  return {
    ids: [jira?.accountId, jira?.username, gitlab?.id, gitlab?.username].filter(
      (value): value is string => Boolean(value),
    ),
    names: [jira?.displayName, jira?.username, gitlab?.displayName, gitlab?.username].filter(
      (value): value is string => Boolean(value),
    ),
    emails: [jira?.emailAddress, gitlab?.email].filter((value): value is string => Boolean(value)),
  };
}

export function useFlowDataset(flow: Flow | null) {
  const catalog = useConnectionsCatalog();
  const jiraConnection =
    catalog.data?.items.find((item) => item.kind === 'jira')?.connection ?? null;
  const gitlabConnection =
    catalog.data?.items.find((item) => item.kind === 'gitlab')?.connection ?? null;
  const jiraIssues = useStoredJiraIssues(jiraConnection?.id);
  const gitlab = useStoredGitLabData(gitlabConnection?.id);
  const needsCurrentUser = flowFilterUsesCurrentUser(flow?.settings.data.filter);
  const jiraMyself = useJiraMyself(jiraConnection?.id, Boolean(jiraConnection) && needsCurrentUser);
  const gitlabMyself = useGitLabMyself(
    gitlabConnection?.id,
    Boolean(gitlabConnection) && needsCurrentUser,
  );

  const snapshot: FlowLocalSnapshot = useMemo(
    () => ({
      jiraIssues: jiraIssues.data?.issues ?? [],
      jiraConnected: Boolean(jiraConnection),
      mergeRequests: gitlab.data?.mergeRequests ?? [],
      pipelines: gitlab.data?.pipelines ?? [],
      gitlabConnected: Boolean(gitlabConnection),
      currentUser: currentUserFromSources(jiraMyself.data ?? null, gitlabMyself.data ?? null),
    }),
    [
      gitlab.data?.mergeRequests,
      gitlab.data?.pipelines,
      gitlabConnection,
      gitlabMyself.data,
      jiraConnection,
      jiraIssues.data?.issues,
      jiraMyself.data,
    ],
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
    mergeRequestsById: useMemo(() => {
      const map = new Map(snapshot.mergeRequests.map((item) => [item.id, item]));
      return map;
    }, [snapshot.mergeRequests]),
    pipelinesById: useMemo(() => {
      const map = new Map(snapshot.pipelines.map((item) => [item.id, item]));
      return map;
    }, [snapshot.pipelines]),
    loading:
      catalog.isPending ||
      (Boolean(jiraConnection) && jiraIssues.isPending) ||
      (Boolean(gitlabConnection) && gitlab.isPending) ||
      (needsCurrentUser && Boolean(jiraConnection) && jiraMyself.isPending) ||
      (needsCurrentUser && Boolean(gitlabConnection) && gitlabMyself.isPending),
  };
}
