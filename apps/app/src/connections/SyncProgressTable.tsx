import { useTranslation } from 'react-i18next';
import type { DictionaryKey } from '../locale/dictionary.en.js';
import {
  Icon,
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
  cx,
} from '../ui';
import type { JiraSyncProgress, JiraSyncStep } from './syncJiraIssues.js';
import styles from './SyncProgressTable.module.css';

const syncSteps: JiraSyncStep[] = ['read-local', 'fetch', 'save', 'people', 'write-mark'];

const syncStepTitleKey: Record<JiraSyncStep, DictionaryKey> = {
  'read-local': 'connections.sync.step.readLocal',
  fetch: 'connections.sync.step.fetch',
  save: 'connections.sync.step.save',
  people: 'connections.sync.step.people',
  'write-mark': 'connections.sync.step.writeMark',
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
  failed: boolean,
): 'done' | 'active' | 'pending' | 'failed' {
  if (finished) return 'done';
  const current = syncSteps.indexOf(progress.step);
  const index = syncSteps.indexOf(step);
  if (index < current) return 'done';
  if (index === current) return failed ? 'failed' : 'active';
  return 'pending';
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
  const sinceLabel = progress.since ? formatUpdatedAt(progress.since) : null;
  const syncedLabel = syncedAt ? formatUpdatedAt(syncedAt) : null;

  const detailFor = (step: JiraSyncStep, state: 'done' | 'active' | 'pending' | 'failed'): string => {
    if (state === 'pending') return t('connections.sync.waiting');
    if (step === 'read-local') {
      if (progress.step === 'read-local' && !finished) return t('connections.sync.readLocalPending');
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

  const summary = failed
    ? t('connections.sync.failed')
    : finished
      ? syncedLabel
        ? t('connections.sync.complete', { time: syncedLabel })
        : t('connections.sync.completeUnknown')
      : progress.step === 'read-local'
        ? t('connections.sync.readLocalPending')
        : progress.mode === 'incremental' && sinceLabel
          ? t('connections.sync.incremental', { time: sinceLabel })
          : t('connections.sync.full');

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
          {syncSteps.map((step) => {
            const state = stepState(step, progress, finished && !failed, failed);
            return (
              <TableRow key={step} className={styles.progressRow}>
                <TableCell className={styles.step}>
                  <span className={styles.cellInner}>{t(syncStepTitleKey[step])}</span>
                </TableCell>
                <TableCell className={styles.status}>
                  <span className={styles.cellInner}>
                    <span
                      className={cx(
                        styles.mark,
                        state === 'done' && styles.markDone,
                        state === 'failed' && styles.markFailed,
                      )}
                      title={
                        state === 'active'
                          ? t('connections.sync.state.active')
                          : state === 'done'
                            ? t('connections.sync.state.done')
                            : state === 'failed'
                              ? t('connections.sync.failed')
                              : t('connections.sync.state.pending')
                      }
                    >
                      {state === 'active' ? (
                        <Spinner label={t(syncStepTitleKey[step])} />
                      ) : state === 'done' ? (
                        <Icon name="check" size="lg" />
                      ) : state === 'failed' ? (
                        <Icon name="alert" size="lg" />
                      ) : (
                        <StatusDot />
                      )}
                    </span>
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
