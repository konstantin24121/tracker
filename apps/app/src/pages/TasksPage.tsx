import { useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { ApiError } from '../api/client';
import type { JiraSyncProgress, JiraSyncStep } from '../connections/syncJiraIssues.js';
import {
  useConnectionKind,
  usePeopleDirectory,
  useStoredJiraIssues,
  useSyncJiraIssues,
} from '../connections/useConnections';
import { personFromJiraUser } from '../people/matchPeople.js';
import type { DictionaryKey } from '../locale/dictionary.en.js';
import {
  Alert,
  AppContent,
  Badge,
  Button,
  EmptyState,
  Icon,
  IconButton,
  Page,
  PersonAvatar,
  Popover,
  SourceIcon,
  Spinner,
  Stack,
  StatusDot,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Text,
  TopBar,
  cx,
} from '../ui';
import styles from './TasksPage.module.css';

const syncSteps: JiraSyncStep[] = ['read-local', 'fetch', 'save', 'people', 'write-mark'];

const syncStepTitleKey: Record<JiraSyncStep, DictionaryKey> = {
  'read-local': 'tasks.sync.step.readLocal',
  fetch: 'tasks.sync.step.fetch',
  save: 'tasks.sync.step.save',
  people: 'tasks.sync.step.people',
  'write-mark': 'tasks.sync.step.writeMark',
};

function formatUpdatedAt(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function stepState(
  step: JiraSyncStep,
  progress: JiraSyncProgress,
  finished: boolean,
): 'done' | 'active' | 'pending' {
  if (finished) return 'done';
  const order: JiraSyncStep[] = ['read-local', 'fetch', 'save', 'people', 'write-mark'];
  const current = order.indexOf(progress.step);
  const index = order.indexOf(step);
  if (index < current) return 'done';
  if (index === current) return 'active';
  return 'pending';
}

function SyncProgressPanel({
  progress,
  finished,
  failed,
}: {
  progress: JiraSyncProgress;
  finished: boolean;
  failed: boolean;
}) {
  const { t } = useTranslation();
  const sinceLabel = progress.since ? formatUpdatedAt(progress.since) : null;

  const detailFor = (step: JiraSyncStep, state: 'done' | 'active' | 'pending'): string => {
    if (state === 'pending') return t('tasks.sync.waiting');
    if (step === 'read-local') {
      if (progress.step === 'read-local' && !finished) return t('tasks.sync.readLocalPending');
      return progress.mode === 'incremental' && sinceLabel
        ? t('tasks.sync.readLocalIncremental', { time: sinceLabel })
        : t('tasks.sync.readLocalFull');
    }
    if (step === 'fetch') {
      return progress.mode === 'incremental'
        ? t('tasks.sync.fetchIncremental', { page: progress.page, count: progress.fetched })
        : t('tasks.sync.fetchFull', { page: progress.page, count: progress.fetched });
    }
    if (step === 'save') {
      return t('tasks.sync.save', { count: progress.saved });
    }
    if (step === 'people') {
      if (progress.peopleTotal === 0) return t('tasks.sync.peoplePending');
      return t('tasks.sync.people', {
        fetched: progress.peopleFetched,
        total: progress.peopleTotal,
      });
    }
    return t('tasks.sync.writeMark');
  };

  const summary = failed
    ? t('tasks.sync.failed')
    : finished
      ? t('tasks.sync.complete')
      : progress.step === 'read-local'
        ? t('tasks.sync.readLocalPending')
        : progress.mode === 'incremental' && sinceLabel
          ? t('tasks.sync.incremental', { time: sinceLabel })
          : t('tasks.sync.full');

  return (
    <Stack gap={6}>
      <Stack gap={2}>
        <Text weight="medium">{t('tasks.syncTitle')}</Text>
        <Text size="sm" tone="muted">
          {summary}
        </Text>
      </Stack>
      <ol className={styles.syncSteps}>
        {syncSteps.map((step) => {
          const state = stepState(step, progress, finished && !failed);
          return (
            <li key={step} className={cx(styles.syncStep, state === 'done' && styles.syncStepDone)}>
              <span className={styles.syncMark}>
                {state === 'active' ? (
                  <Spinner label={t(syncStepTitleKey[step])} />
                ) : state === 'done' ? (
                  <Icon name="check" />
                ) : (
                  <StatusDot />
                )}
              </span>
              <div className={styles.syncCopy}>
                <Text weight="medium">{t(syncStepTitleKey[step])}</Text>
                <Text size="sm" tone="muted">
                  {detailFor(step, state)}
                </Text>
              </div>
            </li>
          );
        })}
      </ol>
    </Stack>
  );
}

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
  const syncFinished = Boolean(sync.progress) && !sync.isPending && sync.isSuccess;
  const syncFailed = Boolean(sync.progress) && !sync.isPending && sync.isError && !needsApproval;

  useEffect(() => {
    if (!connected || !connection || !storedReady) return;
    if (autoSyncFor.current === connection.id) return;
    autoSyncFor.current = connection.id;
    sync.mutate(false);
  }, [connected, connection, storedReady, sync]);

  const syncedLabel = useMemo(() => {
    if (!meta) return null;
    return t('tasks.syncedAt', { time: formatUpdatedAt(meta.syncedAt), count: meta.issueCount });
  }, [meta, t]);

  return (
    <>
      <TopBar
        title={t('home.section.tasks')}
        actions={
          connected ? (
            <>
              {sync.progress ? (
                <Popover
                  trigger={
                    <IconButton label={t('tasks.sync.open')}>
                      {sync.isPending ? (
                        <Spinner label={t('tasks.syncing')} />
                      ) : syncFailed ? (
                        <Icon name="alert" />
                      ) : (
                        <Icon name="sync" />
                      )}
                    </IconButton>
                  }
                >
                  <SyncProgressPanel
                    progress={sync.progress}
                    finished={syncFinished}
                    failed={syncFailed}
                  />
                </Popover>
              ) : null}
              <Button
                variant="primary"
                onClick={() => sync.mutate(needsApproval)}
                disabled={sync.isPending}
              >
                {sync.isPending ? t('tasks.syncing') : t('tasks.refresh')}
              </Button>
            </>
          ) : null
        }
      />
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

              {needsApproval ? (
                <Alert>
                  {t('tasks.needsApproval')}{' '}
                  <Button size="sm" onClick={() => sync.mutate(true)}>
                    {t('tasks.approve')}
                  </Button>
                </Alert>
              ) : null}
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
                          <a
                            className={styles.key}
                            href={issue.url ?? undefined}
                            target="_blank"
                            rel="noreferrer"
                          >
                            <SourceIcon kind="jira" />
                            {issue.key}
                          </a>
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
                        <TableCell muted>{formatUpdatedAt(issue.updatedAt)}</TableCell>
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
