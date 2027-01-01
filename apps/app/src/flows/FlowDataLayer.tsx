import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { flowDatasetFields, resolveFlowBinds, type Flow, type Person } from '@tacker/shared';
import {
  Alert,
  EmptyState,
  Pagination,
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
} from '../ui';
import { usePeopleDirectory } from '../connections/useConnections.js';
import { formatFlowConnection } from './assembleFlowDataset.js';
import { FlowFieldValue } from './FlowFieldValue.js';
import { useFlowDataset } from './useFlowDataset.js';
import styles from './FlowDataLayer.module.css';

const PAGE_SIZE = 50;

export function FlowDataLayer({ flow }: { flow: Flow }) {
  const { t } = useTranslation();
  const data = flow.settings.data;
  const { dataset, issuesById, mergeRequestsById, pipelinesById, loading } = useFlowDataset(flow);
  const people = usePeopleDirectory();
  const directory = people.data?.byIdentity ?? new Map<string, Person>();
  const peopleList = people.data?.people ?? [];
  const [page, setPage] = useState(1);
  const records = dataset?.records ?? [];
  const pageCount = Math.max(1, Math.ceil(records.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageRecords = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return records.slice(start, start + PAGE_SIZE);
  }, [currentPage, records]);

  if (!data.entity) {
    return (
      <EmptyState
        icon="list"
        title={t('flow.dataEmptyTitle')}
        description={data.description || t('flow.dataEmptyDescription')}
      />
    );
  }

  if (loading || !dataset) {
    return (
      <div className={styles.center}>
        <Spinner />
      </div>
    );
  }

  const entity = data.entity;
  const columns = flowDatasetFields(entity, resolveFlowBinds(data));
  const gapMessage =
    dataset.gap === 'source_missing'
      ? t('flow.dataSourceMissing')
      : dataset.gap === 'snapshot_empty'
        ? t('flow.dataSnapshotEmpty')
        : dataset.gap === 'unsupported_source'
          ? t('flow.dataUnsupportedSource')
          : dataset.gap === 'invalid_filter'
            ? t('flow.dataInvalidFilter')
            : dataset.incomplete
              ? t('flow.dataGitLabIncomplete')
              : null;

  return (
    <Stack gap={6} className={styles.layer}>
      <Stack gap={2}>
        {data.description || entity.description ? (
          <Text tone="muted">{data.description || entity.description}</Text>
        ) : null}
        {records.length > 0 ? (
          <Text tone="muted" size="sm">
            {t('flow.dataSetCount', { count: records.length })}
          </Text>
        ) : null}
      </Stack>
      {gapMessage ? <Alert tone="warning">{gapMessage}</Alert> : null}
      {records.length === 0 ? (
        <EmptyState
          icon="list"
          title={t('flow.dataSetEmptyTitle')}
          description={
            data.filter ? t('flow.dataSetFilteredEmptyDescription') : t('flow.dataSetEmptyDescription')
          }
        />
      ) : (
        <>
          <div className={styles.tableScroll}>
            <Table className={styles.table}>
              <TableHead>
                <TableRow>
                  <TableHeader>{t('flow.dataColumnId')}</TableHeader>
                  <TableHeader>{t('flow.dataColumnConnections')}</TableHeader>
                  {columns.map((field) => (
                    <TableHeader key={field.key}>{field.title}</TableHeader>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {pageRecords.map((record) => (
                  <TableRow key={record.id}>
                    <TableCell className={styles.id}>{record.id}</TableCell>
                    <TableCell className={styles.id}>
                      <span className={styles.connections}>
                        {record.connections.map((connection) => (
                          <span
                            key={`${connection.source}:${connection.kind}:${connection.id}`}
                            className={styles.connection}
                          >
                            <SourceIcon kind={connection.source} size="sm" />
                            {formatFlowConnection(connection, {
                              issue: issuesById.get(connection.id),
                              mergeRequest: mergeRequestsById.get(connection.id),
                              pipeline: pipelinesById.get(connection.id),
                            })}
                          </span>
                        ))}
                      </span>
                    </TableCell>
                    {columns.map((field) => (
                      <TableCell key={field.key} muted={record.fields[field.key] == null}>
                        <FlowFieldValue
                          field={field}
                          record={record}
                          directory={directory}
                          people={peopleList}
                        />
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {pageCount > 1 ? (
            <Pagination
              page={currentPage}
              pageCount={pageCount}
              onChange={setPage}
              previousLabel={t('flow.dataPrevPage')}
              nextLabel={t('flow.dataNextPage')}
            />
          ) : null}
        </>
      )}
    </Stack>
  );
}
