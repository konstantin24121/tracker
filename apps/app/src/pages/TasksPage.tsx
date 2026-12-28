import { useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { ApiError } from '../api/client';
import {
  useConnectionKind,
  usePeopleDirectory,
  useStoredGitLabData,
  useStoredJiraIssues,
  useSyncGitLab,
  useSyncJiraIssues,
} from '../connections/useConnections';
import { NeedsApprovalAlert } from '../connections/NeedsApprovalAlert.js';
import { formatDateTime } from '../formatDateTime.js';
import { personFromGitLabUser, personFromJiraUser } from '../people/matchPeople.js';
import {
  Alert,
  AppContent,
  Badge,
  Button,
  EmptyState,
  Page,
  PersonAvatar,
  SourceIcon,
  Spinner,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Text,
  TextLink,
  TopBar,
} from '../ui';

export function TasksPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const jira = useConnectionKind('jira');
  const gitlab = useConnectionKind('gitlab');
  const jiraConnection = jira.item?.connection ?? null;
  const gitlabConnection = gitlab.item?.connection ?? null;
  const jiraConnected = jiraConnection?.status === 'active';
  const gitlabConnected = gitlabConnection?.status === 'active';
  const storedIssues = useStoredJiraIssues(jiraConnection?.id);
  const storedGitLab = useStoredGitLabData(gitlabConnection?.id);
  const people = usePeopleDirectory();
  const jiraSync = useSyncJiraIssues(jiraConnection?.id);
  const gitlabSync = useSyncGitLab(gitlabConnection?.id);
  const issues = storedIssues.data?.issues ?? [];
  const jiraMeta = storedIssues.data?.meta ?? null;
  const mergeRequests = storedGitLab.data?.mergeRequests ?? [];
  const projects = storedGitLab.data?.projects ?? [];
  const branches = storedGitLab.data?.branches ?? [];
  const pipelines = storedGitLab.data?.pipelines ?? [];
  const gitlabMeta = storedGitLab.data?.meta ?? null;
  const jiraReady = Boolean(storedIssues.data) || storedIssues.isError || !jiraConnected;
  const gitlabReady = Boolean(storedGitLab.data) || storedGitLab.isError || !gitlabConnected;
  const jiraNeedsApproval =
    jiraSync.error instanceof ApiError && jiraSync.error.code === 'PERMISSION_REQUIRED';
  const gitlabNeedsApproval =
    gitlabSync.error instanceof ApiError && gitlabSync.error.code === 'PERMISSION_REQUIRED';
  const autoJiraSyncFor = useRef<string | null>(null);
  const autoGitLabSyncFor = useRef<string | null>(null);

  useEffect(() => {
    if (!jiraConnected || !jiraConnection || !jiraReady) return;
    if (autoJiraSyncFor.current === jiraConnection.id) return;
    autoJiraSyncFor.current = jiraConnection.id;
    jiraSync.mutate(false);
  }, [jiraConnected, jiraConnection, jiraReady, jiraSync]);

  useEffect(() => {
    if (!gitlabConnected || !gitlabConnection || !gitlabReady) return;
    if (autoGitLabSyncFor.current === gitlabConnection.id) return;
    autoGitLabSyncFor.current = gitlabConnection.id;
    gitlabSync.mutate(false);
  }, [gitlabConnected, gitlabConnection, gitlabReady, gitlabSync]);

  const jiraSyncedLabel = useMemo(() => {
    if (!jiraMeta) return null;
    return t('tasks.syncedAt', {
      time: formatDateTime(jiraMeta.syncedAt),
      count: jiraMeta.issueCount,
    });
  }, [jiraMeta, t]);

  const gitlabSyncedLabel = useMemo(() => {
    if (!gitlabMeta) return null;
    return t('tasks.gitlabSyncedAt', {
      time: formatDateTime(gitlabMeta.syncedAt),
      mergeRequests: gitlabMeta.mergeRequestCount,
      projects: gitlabMeta.projectCount,
    });
  }, [gitlabMeta, t]);

  const catalogPending = jira.isPending || gitlab.isPending;
  const anyConnected = jiraConnected || gitlabConnected;
  const storedReady = jiraReady && gitlabReady;

  return (
    <>
      <TopBar title={t('home.section.tasks')} />
      <AppContent>
        <Page table align="start">
          {catalogPending || (anyConnected && !storedReady) ? <Spinner /> : null}
          {jira.isError || gitlab.isError ? (
            <Alert tone="danger">{t('connections.loadError')}</Alert>
          ) : null}

          {!catalogPending && !anyConnected ? (
            <EmptyState
              icon="plug"
              title={t('tasks.connectTitle')}
              description={t('tasks.connectDescription')}
              action={
                <Button variant="primary" onClick={() => navigate('/connections')}>
                  {t('connections.connect')}
                </Button>
              }
            />
          ) : null}

          {jiraConnected ? (
            <Stack gap={7}>
              <Stack direction="row" align="between">
                <Stack gap={2}>
                  <Text weight="medium">{t('tasks.jiraTitle')}</Text>
                  <Text size="sm" tone="muted">
                    {jiraSyncedLabel ?? t('tasks.localHint')}
                  </Text>
                </Stack>
                <Badge tone="neutral">{t('tasks.localBadge')}</Badge>
              </Stack>

              {jiraNeedsApproval ? (
                <NeedsApprovalAlert onApprove={() => jiraSync.mutate(true)} />
              ) : null}
              {jiraSync.isError && !jiraNeedsApproval ? (
                <Alert tone="danger">{t('tasks.syncFailed')}</Alert>
              ) : null}
              {jiraMeta?.truncated ? <Alert>{t('tasks.truncated')}</Alert> : null}

              {issues.length > 0 ? (
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableHeader>{t('tasks.column.key')}</TableHeader>
                      <TableHeader>{t('tasks.column.summary')}</TableHeader>
                      <TableHeader>{t('tasks.column.status')}</TableHeader>
                      <TableHeader>{t('tasks.column.assignee')}</TableHeader>
                      <TableHeader>{t('tasks.column.updated')}</TableHeader>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {issues.map((issue) => (
                      <TableRow key={issue.storageKey}>
                        <TableCell>
                          <TextLink
                            href={issue.url ?? undefined}
                            target="_blank"
                            rel="noreferrer"
                            leading={<SourceIcon kind="jira" />}
                          >
                            {issue.key}
                          </TextLink>
                        </TableCell>
                        <TableCell>{issue.summary}</TableCell>
                        <TableCell muted>{issue.status ?? t('common.none')}</TableCell>
                        <TableCell>
                          {issue.assignee && jiraConnection ? (
                            <PersonAvatar
                              showName
                              person={personFromJiraUser(
                                jiraConnection.id,
                                issue.assignee,
                                people.data?.byIdentity ?? new Map(),
                              )}
                            />
                          ) : (
                            t('common.none')
                          )}
                        </TableCell>
                        <TableCell muted>{formatDateTime(issue.updatedAt)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              ) : null}

              {jiraReady && !jiraSync.isPending && issues.length === 0 && !jiraSync.isError ? (
                <EmptyState
                  icon="board"
                  title={t('home.tasksEmptyTitle')}
                  description={t('tasks.emptyConnected')}
                />
              ) : null}
            </Stack>
          ) : null}

          {gitlabConnected ? (
            <Stack gap={7}>
              <Stack direction="row" align="between">
                <Stack gap={2}>
                  <Text weight="medium">{t('tasks.gitlabTitle')}</Text>
                  <Text size="sm" tone="muted">
                    {gitlabSyncedLabel ?? t('tasks.gitlabLocalHint')}
                  </Text>
                </Stack>
                <Badge tone="neutral">{t('tasks.localBadge')}</Badge>
              </Stack>

              {gitlabNeedsApproval ? (
                <NeedsApprovalAlert
                  message={t('tasks.gitlabNeedsApproval')}
                  onApprove={() => gitlabSync.mutate(true)}
                />
              ) : null}
              {gitlabSync.isError && !gitlabNeedsApproval ? (
                <Alert tone="danger">{t('tasks.gitlabSyncFailed')}</Alert>
              ) : null}
              {gitlabMeta?.truncated ? <Alert>{t('tasks.gitlabTruncated')}</Alert> : null}

              {mergeRequests.length > 0 ? (
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableHeader>{t('tasks.column.mergeRequest')}</TableHeader>
                      <TableHeader>{t('tasks.column.summary')}</TableHeader>
                      <TableHeader>{t('tasks.column.status')}</TableHeader>
                      <TableHeader>{t('tasks.column.author')}</TableHeader>
                      <TableHeader>{t('tasks.column.updated')}</TableHeader>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {mergeRequests.map((mergeRequest) => (
                      <TableRow key={mergeRequest.storageKey}>
                        <TableCell>
                          <TextLink
                            href={mergeRequest.url ?? undefined}
                            target="_blank"
                            rel="noreferrer"
                            leading={<SourceIcon kind="gitlab" />}
                          >
                            {mergeRequest.projectPath
                              ? `${mergeRequest.projectPath}!${mergeRequest.iid}`
                              : `!${mergeRequest.iid}`}
                          </TextLink>
                        </TableCell>
                        <TableCell>{mergeRequest.title}</TableCell>
                        <TableCell muted>{mergeRequest.state}</TableCell>
                        <TableCell>
                          {mergeRequest.author && gitlabConnection ? (
                            <PersonAvatar
                              showName
                              person={personFromGitLabUser(
                                gitlabConnection.id,
                                mergeRequest.author,
                                people.data?.byIdentity ?? new Map(),
                              )}
                            />
                          ) : (
                            t('common.none')
                          )}
                        </TableCell>
                        <TableCell muted>{formatDateTime(mergeRequest.updatedAt)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              ) : null}

              {projects.length > 0 ? (
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableHeader>{t('tasks.column.repository')}</TableHeader>
                      <TableHeader>{t('tasks.column.defaultBranch')}</TableHeader>
                      <TableHeader>{t('tasks.column.updated')}</TableHeader>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {projects.map((project) => (
                      <TableRow key={project.storageKey}>
                        <TableCell>
                          <TextLink
                            href={project.url ?? undefined}
                            target="_blank"
                            rel="noreferrer"
                            leading={<SourceIcon kind="gitlab" />}
                          >
                            {project.pathWithNamespace}
                          </TextLink>
                        </TableCell>
                        <TableCell muted>{project.defaultBranch ?? t('common.none')}</TableCell>
                        <TableCell muted>{formatDateTime(project.lastActivityAt)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              ) : null}

              {branches.length > 0 ? (
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableHeader>{t('tasks.column.branch')}</TableHeader>
                      <TableHeader>{t('tasks.column.repository')}</TableHeader>
                      <TableHeader>{t('tasks.column.updated')}</TableHeader>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {branches.map((branch) => (
                      <TableRow key={branch.storageKey}>
                        <TableCell>
                          <TextLink href={branch.url ?? undefined} target="_blank" rel="noreferrer">
                            {branch.name}
                          </TextLink>
                        </TableCell>
                        <TableCell muted>{branch.projectPath}</TableCell>
                        <TableCell muted>{formatDateTime(branch.committedAt)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              ) : null}

              {pipelines.length > 0 ? (
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableHeader>{t('tasks.column.build')}</TableHeader>
                      <TableHeader>{t('tasks.column.repository')}</TableHeader>
                      <TableHeader>{t('tasks.column.status')}</TableHeader>
                      <TableHeader>{t('tasks.column.updated')}</TableHeader>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {pipelines.map((pipeline) => (
                      <TableRow key={pipeline.storageKey}>
                        <TableCell>
                          <TextLink
                            href={pipeline.url ?? undefined}
                            target="_blank"
                            rel="noreferrer"
                            leading={<SourceIcon kind="gitlab" />}
                          >
                            {pipeline.ref ?? pipeline.sha ?? pipeline.id}
                          </TextLink>
                        </TableCell>
                        <TableCell muted>{pipeline.projectPath ?? t('common.none')}</TableCell>
                        <TableCell muted>{pipeline.status ?? t('common.none')}</TableCell>
                        <TableCell muted>{formatDateTime(pipeline.updatedAt)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              ) : null}

              {gitlabReady &&
              !gitlabSync.isPending &&
              mergeRequests.length === 0 &&
              projects.length === 0 &&
              !gitlabSync.isError ? (
                <EmptyState
                  icon="board"
                  title={t('home.tasksEmptyTitle')}
                  description={t('tasks.gitlabEmptyConnected')}
                />
              ) : null}
            </Stack>
          ) : null}
        </Page>
      </AppContent>
    </>
  );
}
