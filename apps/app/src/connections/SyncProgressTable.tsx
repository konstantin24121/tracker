import { useTranslation } from 'react-i18next';
import type { DictionaryKey } from '../locale/dictionary.en.js';
import { formatDateTime } from '../formatDateTime.js';
import {
  Stack,
  StatusMark,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Text,
} from '../ui';
import type { GitLabSyncProgress, GitLabSyncStep } from './syncGitLab.js';
import type { JiraSyncProgress, JiraSyncStep } from './syncJiraIssues.js';
import type { SlackSyncProgress, SlackSyncStep } from './syncSlack.js';
import styles from './SyncProgressTable.module.css';

const jiraSyncSteps: JiraSyncStep[] = ['read-local', 'fetch', 'save', 'people', 'write-mark'];
const gitlabSyncSteps: GitLabSyncStep[] = [
  'read-local',
  'projects',
  'merge-requests',
  'branches',
  'pipelines',
  'people',
  'write-mark',
];
const slackSyncSteps: SlackSyncStep[] = [
  'read-local',
  'channels',
  'messages',
  'people',
  'write-mark',
];

const jiraSyncStepTitleKey: Record<JiraSyncStep, DictionaryKey> = {
  'read-local': 'connections.sync.step.readLocal',
  fetch: 'connections.sync.step.fetch',
  save: 'connections.sync.step.save',
  people: 'connections.sync.step.people',
  'write-mark': 'connections.sync.step.writeMark',
};

const gitlabSyncStepTitleKey: Record<GitLabSyncStep, DictionaryKey> = {
  'read-local': 'connections.sync.step.readLocal',
  projects: 'connections.gitlabSync.step.projects',
  'merge-requests': 'connections.gitlabSync.step.mergeRequests',
  branches: 'connections.gitlabSync.step.branches',
  pipelines: 'connections.gitlabSync.step.pipelines',
  people: 'connections.sync.step.people',
  'write-mark': 'connections.sync.step.writeMark',
};

const slackSyncStepTitleKey: Record<SlackSyncStep, DictionaryKey> = {
  'read-local': 'connections.sync.step.readLocal',
  channels: 'connections.slackSync.step.channels',
  messages: 'connections.slackSync.step.messages',
  people: 'connections.sync.step.people',
  'write-mark': 'connections.sync.step.writeMark',
};

interface SyncProgressView {
  mode: 'full' | 'incremental';
  step: string;
  since: string | null;
  page: number;
  fetched: number;
  saved: number;
  peopleFetched: number;
  peopleTotal: number;
}

function stepState(
  steps: string[],
  step: string,
  progress: SyncProgressView,
  finished: boolean,
  failed: boolean,
): 'done' | 'active' | 'pending' | 'failed' {
  if (finished) return 'done';
  const current = steps.indexOf(progress.step);
  const index = steps.indexOf(step);
  if (index < current) return 'done';
  if (index === current) return failed ? 'failed' : 'active';
  return 'pending';
}

function SyncProgressTableView({
  steps,
  titleKey,
  progress,
  finished,
  failed,
  syncedAt,
  detailFor,
  fullSummaryKey,
  incrementalSummaryKey,
}: {
  steps: string[];
  titleKey: Record<string, DictionaryKey>;
  progress: SyncProgressView;
  finished: boolean;
  failed: boolean;
  syncedAt: string | null;
  detailFor: (step: string, state: 'done' | 'active' | 'pending' | 'failed') => string;
  fullSummaryKey: DictionaryKey;
  incrementalSummaryKey: DictionaryKey;
}) {
  const { t } = useTranslation();
  const sinceLabel = progress.since ? formatDateTime(progress.since) : null;
  const syncedLabel = syncedAt ? formatDateTime(syncedAt) : null;

  const stateLabel = (state: 'done' | 'active' | 'pending' | 'failed'): string => {
    if (state === 'active') return t('connections.sync.state.active');
    if (state === 'done') return t('connections.sync.state.done');
    if (state === 'failed') return t('connections.sync.failed');
    return t('connections.sync.state.pending');
  };

  const summary = failed
    ? t('connections.sync.failed')
    : finished
      ? syncedLabel
        ? t('connections.sync.complete', { time: syncedLabel })
        : t('connections.sync.completeUnknown')
      : progress.step === 'read-local'
        ? t('connections.sync.readLocalPending')
        : progress.mode === 'incremental' && sinceLabel
          ? t(incrementalSummaryKey, { time: sinceLabel })
          : t(fullSummaryKey);

  return (
    <Stack gap={4}>
      <Stack direction="row" align="between" className={styles.header}>
        <Text weight="medium">
          {finished && !failed ? t('connections.sync.doneTitle') : t('connections.sync.title')}
        </Text>
        <Text size="sm" tone="muted" className={styles.summary}>
          {summary}
        </Text>
      </Stack>
      <Table className={styles.table}>
        <TableHead>
          <TableRow>
            <TableHeader className={styles.step}>{t('connections.sync.column.step')}</TableHeader>
            <TableHeader className={styles.status}>
              {t('connections.sync.column.status')}
            </TableHeader>
            <TableHeader>{t('connections.sync.column.detail')}</TableHeader>
          </TableRow>
        </TableHead>
        <TableBody>
          {steps.map((step) => {
            const state = stepState(steps, step, progress, finished && !failed, failed);
            return (
              <TableRow key={step} className={styles.progressRow}>
                <TableCell className={styles.step}>
                  <span className={styles.cellInner}>
                    {t(titleKey[step] ?? 'connections.operation.unknown')}
                  </span>
                </TableCell>
                <TableCell className={styles.status}>
                  <span className={styles.cellInner}>
                    <StatusMark state={state} label={stateLabel(state)} />
                  </span>
                </TableCell>
                <TableCell muted className={styles.detail}>
                  <span className={styles.cellInner}>{detailFor(step, state)}</span>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </Stack>
  );
}

export function SyncProgressTable({
  progress,
  finished,
  failed,
  syncedAt,
}: {
  progress: JiraSyncProgress;
  finished: boolean;
  failed: boolean;
  syncedAt: string | null;
}) {
  const { t } = useTranslation();
  const sinceLabel = progress.since ? formatDateTime(progress.since) : null;

  const detailFor = (step: string, state: 'done' | 'active' | 'pending' | 'failed'): string => {
    if (state === 'pending') return t('connections.sync.waiting');
    if (step === 'read-local') {
      if (progress.step === 'read-local' && !finished)
        return t('connections.sync.readLocalPending');
      return progress.mode === 'incremental' && sinceLabel
        ? t('connections.sync.readLocalIncremental', { time: sinceLabel })
        : t('connections.sync.readLocalFull');
    }
    if (step === 'fetch') {
      return progress.mode === 'incremental'
        ? t('connections.sync.fetchIncremental', { page: progress.page, count: progress.fetched })
        : t('connections.sync.fetchFull', { page: progress.page, count: progress.fetched });
    }
    if (step === 'save') {
      return t('connections.sync.save', { count: progress.saved });
    }
    if (step === 'people') {
      if (progress.peopleTotal === 0) return t('connections.sync.peoplePending');
      return t('connections.sync.people', {
        fetched: progress.peopleFetched,
        total: progress.peopleTotal,
      });
    }
    return t('connections.sync.writeMark');
  };

  return (
    <SyncProgressTableView
      steps={jiraSyncSteps}
      titleKey={jiraSyncStepTitleKey}
      progress={progress}
      finished={finished}
      failed={failed}
      syncedAt={syncedAt}
      detailFor={detailFor}
      fullSummaryKey="connections.sync.full"
      incrementalSummaryKey="connections.sync.incremental"
    />
  );
}

export function GitLabSyncProgressTable({
  progress,
  finished,
  failed,
  syncedAt,
}: {
  progress: GitLabSyncProgress;
  finished: boolean;
  failed: boolean;
  syncedAt: string | null;
}) {
  const { t } = useTranslation();
  const sinceLabel = progress.since ? formatDateTime(progress.since) : null;

  const detailFor = (step: string, state: 'done' | 'active' | 'pending' | 'failed'): string => {
    if (state === 'pending') return t('connections.sync.waiting');
    if (step === 'read-local') {
      if (progress.step === 'read-local' && !finished)
        return t('connections.sync.readLocalPending');
      return progress.mode === 'incremental' && sinceLabel
        ? t('connections.sync.readLocalIncremental', { time: sinceLabel })
        : t('connections.gitlabSync.readLocalFull');
    }
    if (
      step === 'projects' ||
      step === 'merge-requests' ||
      step === 'branches' ||
      step === 'pipelines'
    ) {
      const stats = progress.stepStats?.[step as GitLabSyncStep] ?? {
        page: progress.page,
        fetched: progress.fetched,
        saved: progress.saved,
      };
      if (step === 'branches' || step === 'pipelines') {
        return progress.mode === 'incremental'
          ? t('connections.gitlabSync.fetchProjectIncremental', {
              page: stats.page,
              count: stats.fetched,
            })
          : t('connections.gitlabSync.fetchProjectFull', {
              page: stats.page,
              count: stats.fetched,
            });
      }
      return progress.mode === 'incremental'
        ? t('connections.gitlabSync.fetchIncremental', {
            page: stats.page,
            count: stats.fetched,
          })
        : t('connections.gitlabSync.fetchFull', { page: stats.page, count: stats.fetched });
    }
    if (step === 'people') {
      if (progress.peopleTotal === 0) return t('connections.gitlabSync.peoplePending');
      return t('connections.sync.people', {
        fetched: progress.peopleFetched,
        total: progress.peopleTotal,
      });
    }
    return t('connections.sync.writeMark');
  };

  return (
    <SyncProgressTableView
      steps={gitlabSyncSteps}
      titleKey={gitlabSyncStepTitleKey}
      progress={progress}
      finished={finished}
      failed={failed}
      syncedAt={syncedAt}
      detailFor={detailFor}
      fullSummaryKey="connections.gitlabSync.full"
      incrementalSummaryKey="connections.gitlabSync.incremental"
    />
  );
}

export function SlackSyncProgressTable({
  progress,
  finished,
  failed,
  syncedAt,
}: {
  progress: SlackSyncProgress;
  finished: boolean;
  failed: boolean;
  syncedAt: string | null;
}) {
  const { t } = useTranslation();
  const sinceLabel = progress.since ? formatDateTime(progress.since) : null;

  const detailFor = (step: string, state: 'done' | 'active' | 'pending' | 'failed'): string => {
    if (state === 'pending') return t('connections.sync.waiting');
    if (step === 'read-local') {
      if (progress.step === 'read-local' && !finished)
        return t('connections.sync.readLocalPending');
      return progress.mode === 'incremental' && sinceLabel
        ? t('connections.sync.readLocalIncremental', { time: sinceLabel })
        : t('connections.slackSync.readLocalFull');
    }
    if (step === 'channels' || step === 'messages') {
      const stats = progress.stepStats?.[step as SlackSyncStep] ?? {
        page: progress.page,
        fetched: progress.fetched,
        saved: progress.saved,
      };
      if (step === 'messages') {
        return progress.mode === 'incremental'
          ? t('connections.slackSync.fetchChannelIncremental', {
              page: stats.page,
              count: stats.fetched,
            })
          : t('connections.slackSync.fetchChannelFull', {
              page: stats.page,
              count: stats.fetched,
            });
      }
      return progress.mode === 'incremental'
        ? t('connections.slackSync.fetchIncremental', {
            page: stats.page,
            count: stats.fetched,
          })
        : t('connections.slackSync.fetchFull', { page: stats.page, count: stats.fetched });
    }
    if (step === 'people') {
      if (progress.peopleTotal === 0) return t('connections.slackSync.peoplePending');
      return t('connections.sync.people', {
        fetched: progress.peopleFetched,
        total: progress.peopleTotal,
      });
    }
    return t('connections.sync.writeMark');
  };

  return (
    <SyncProgressTableView
      steps={slackSyncSteps}
      titleKey={slackSyncStepTitleKey}
      progress={progress}
      finished={finished}
      failed={failed}
      syncedAt={syncedAt}
      detailFor={detailFor}
      fullSummaryKey="connections.slackSync.full"
      incrementalSummaryKey="connections.slackSync.incremental"
    />
  );
}
