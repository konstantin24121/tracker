import { useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { ApiError } from '../api/client';
import {
  useConnectionKind,
  usePeopleDirectory,
  useStoredJiraIssues,
  useSyncJiraIssues,
} from '../connections/useConnections';
import { NeedsApprovalAlert } from '../connections/NeedsApprovalAlert.js';
import { formatDateTime } from '../formatDateTime.js';
import { personFromJiraUser } from '../people/matchPeople.js';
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
  const connection = jira.item?.connection ?? null;
  const connected = connection?.status === 'active';
  const stored = useStoredJiraIssues(connection?.id);
  const people = usePeopleDirectory();
  const sync = useSyncJiraIssues(connection?.id);
  const issues = stored.data?.issues ?? [];
  const meta = stored.data?.meta ?? null;
  const storedReady = Boolean(stored.data) || stored.isError;
  const needsApproval = sync.error instanceof ApiError && sync.error.code === 'PERMISSION_REQUIRED';
  const autoSyncFor = useRef<string | null>(null);

  useEffect(() => {
    if (!connected || !connection || !storedReady) return;
    if (autoSyncFor.current === connection.id) return;
    autoSyncFor.current = connection.id;
    sync.mutate(false);
  }, [connected, connection, storedReady, sync]);

  const syncedLabel = useMemo(() => {
    if (!meta) return null;
    return t('tasks.syncedAt', { time: formatDateTime(meta.syncedAt), count: meta.issueCount });
  }, [meta, t]);

  return (
    <>
      <TopBar title={t('home.section.tasks')} />
      <AppContent>
        <Page table align="start">
          {jira.isPending || (connected && !storedReady) ? <Spinner /> : null}
          {jira.isError ? <Alert tone="danger">{t('connections.loadError')}</Alert> : null}

          {!jira.isPending && !connected ? (
            <EmptyState
              icon="plug"
              title={t('tasks.connectTitle')}
              description={t('tasks.connectDescription')}
              action={
                <Button variant="primary" onClick={() => navigate('/connections/jira')}>
                  {t('connections.connect')}
                </Button>
              }
            />
          ) : null}

          {connected ? (
            <Stack gap={7}>
              <Stack direction="row" align="between">
                <Stack gap={2}>
                  <Text weight="medium">{t('tasks.jiraTitle')}</Text>
                  <Text size="sm" tone="muted">
                    {syncedLabel ?? t('tasks.localHint')}
                  </Text>
                </Stack>
                <Badge tone="neutral">{t('tasks.localBadge')}</Badge>
              </Stack>

              {needsApproval ? <NeedsApprovalAlert onApprove={() => sync.mutate(true)} /> : null}
              {sync.isError && !needsApproval ? (
                <Alert tone="danger">{t('tasks.syncFailed')}</Alert>
              ) : null}
              {meta?.truncated ? <Alert>{t('tasks.truncated')}</Alert> : null}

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
                          {issue.assignee && connection ? (
                            <PersonAvatar
                              showName
                              person={personFromJiraUser(
                                connection.id,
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

              {storedReady && !sync.isPending && issues.length === 0 && !sync.isError ? (
                <EmptyState
                  icon="board"
                  title={t('home.tasksEmptyTitle')}
                  description={t('tasks.emptyConnected')}
                />
              ) : null}
            </Stack>
          ) : null}
        </Page>
      </AppContent>
    </>
  );
}
