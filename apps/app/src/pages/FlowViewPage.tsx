import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router';
import { flowEditPath } from '../flows/paths';
import { useFlowDataSync } from '../flows/useFlowDataSync';
import { useFlow } from '../flows/useFlows';
import { formatDateTime } from '../formatDateTime';
import { Alert, AppContent, Button, EmptyState, Icon, Spinner, Stack, Text, TopBar } from '../ui';
import styles from './FlowViewPage.module.css';

export function FlowViewPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { flowId } = useParams();
  const flowQuery = useFlow(flowId);
  const dataSync = useFlowDataSync();
  const flow = flowQuery.data?.flow ?? null;

  if (flowQuery.isPending) {
    return (
      <>
        <TopBar title={t('home.section.flows')} />
        <AppContent fill>
          <div className={styles.stage}>
            <Spinner />
          </div>
        </AppContent>
      </>
    );
  }

  if (!flow) {
    return (
      <>
        <TopBar title={t('home.section.flows')} />
        <AppContent fill>
          <div className={styles.stage}>
            <EmptyState
              icon="board"
              title={t('flow.notFound')}
              action={<Button onClick={() => navigate('/')}>{t('flow.backToList')}</Button>}
            />
          </div>
        </AppContent>
      </>
    );
  }

  const visualization = flow.settings.visualization;
  const lastSyncLabel = dataSync.lastSync
    ? t('flow.lastSync', { time: formatDateTime(dataSync.lastSync) })
    : t('flow.neverSynced');
  const empty = !(visualization.description || visualization.schema);

  return (
    <>
      <TopBar
        title={flow.title}
        actions={
          <div className={styles.actions}>
            <Text tone="muted" size="sm">
              {dataSync.syncing ? t('flow.syncing') : lastSyncLabel}
            </Text>
            <Button
              size="sm"
              icon={<Icon name="sync" size="sm" />}
              loading={dataSync.syncing}
              disabled={!dataSync.connected || dataSync.syncing}
              onClick={() => dataSync.sync(dataSync.needsApproval)}
            >
              {t('flow.sync')}
            </Button>
            <Button
              size="sm"
              icon={<Icon name="edit" size="sm" />}
              onClick={() => navigate(flowEditPath(flow.id))}
            >
              {t('flow.edit')}
            </Button>
          </div>
        }
      />
      <AppContent fill>
        <div className={styles.view}>
          {dataSync.needsApproval ? (
            <Alert tone="warning">{t('flow.syncNeedApproval')}</Alert>
          ) : null}
          {dataSync.failed ? <Alert tone="danger">{t('flow.syncFailed')}</Alert> : null}
          {!dataSync.connected ? <Alert tone="warning">{t('flow.syncNeedConnect')}</Alert> : null}
          {empty ? (
            <div className={styles.stage}>
              <EmptyState
                icon="layout"
                title={t('flow.viewEmptyTitle')}
                description={t('flow.viewEmptyDescription')}
                action={
                  <Button variant="primary" onClick={() => navigate(flowEditPath(flow.id))}>
                    {t('flow.edit')}
                  </Button>
                }
              />
            </div>
          ) : (
            <Stack gap={6}>
              <Text weight="medium">{t('flow.layer.visualization')}</Text>
              <Text tone="muted">
                {visualization.description || t('flow.viewEmptyDescription')}
              </Text>
            </Stack>
          )}
        </div>
      </AppContent>
    </>
  );
}
