import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import {
  ApiRoutes,
  ConnectionErrorCode,
  SourceKind,
  type ConnectionPermissionMode,
} from '@tacker/shared';
import {
  useConnectionKind,
  useDisconnectConnection,
  useJiraMyself,
  useUpdateConnectionPermissions,
} from '../connections/useConnections';
import type { DictionaryKey } from '../locale/dictionary.en.js';
import {
  Alert,
  AppContent,
  Badge,
  Button,
  Card,
  Heading,
  Icon,
  IconButton,
  Page,
  Select,
  SourceIcon,
  Spinner,
  Stack,
  Tabs,
  Text,
  TopBar,
} from '../ui';
import styles from './ConnectionDetailPage.module.css';

const errorKeys: Record<ConnectionErrorCode, DictionaryKey> = {
  oauth_denied: 'connections.error.oauth_denied',
  oauth_state_mismatch: 'connections.error.oauth_state_mismatch',
  oauth_exchange_failed: 'connections.error.oauth_exchange_failed',
  oauth_not_configured: 'connections.error.oauth_not_configured',
  oauth_no_site: 'connections.error.oauth_no_site',
};

const operationTitleKey: Record<string, DictionaryKey> = {
  'jira.myself': 'connections.operation.jiraMyself',
  'jira.listProjects': 'connections.operation.jiraListProjects',
  'jira.getIssue': 'connections.operation.jiraGetIssue',
  'jira.searchIssues': 'connections.operation.jiraSearchIssues',
};

const operationHintKey: Record<string, DictionaryKey> = {
  'jira.myself': 'connections.operation.jiraMyselfHint',
  'jira.listProjects': 'connections.operation.jiraListProjectsHint',
  'jira.getIssue': 'connections.operation.jiraGetIssueHint',
  'jira.searchIssues': 'connections.operation.jiraSearchIssuesHint',
};

export function ConnectionDetailPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { kind: rawKind } = useParams();
  const [params] = useSearchParams();
  const kind = SourceKind.safeParse(rawKind);
  const [tab, setTab] = useState('overview');
  const catalog = useConnectionKind(kind.success ? kind.data : 'jira');
  const connection = catalog.item?.connection ?? null;
  const connected = connection?.status === 'active';
  const updatePermissions = useUpdateConnectionPermissions(connection?.id);
  const disconnect = useDisconnectConnection(connection?.id);
  const myself = useJiraMyself(connection?.id, Boolean(connected && kind.data === 'jira'));
  const errorCode = ConnectionErrorCode.safeParse(params.get('connectionError'));

  const connectHref = useMemo(() => {
    const returnTo = `/connections/${kind.success ? kind.data : 'jira'}`;
    return `${ApiRoutes.connections.jiraOAuthStart}?${new URLSearchParams({ returnTo })}`;
  }, [kind]);

  if (!kind.success || kind.data !== 'jira') {
    return (
      <>
        <TopBar
          title={t('home.section.connections')}
          leading={
            <IconButton label={t('connections.back')} onClick={() => navigate('/connections')}>
              <Icon name="chevronLeft" />
            </IconButton>
          }
        />
        <AppContent>
          <Page>
            <Alert tone="danger">{t('connections.unknown')}</Alert>
          </Page>
        </AppContent>
      </>
    );
  }

  const onPermissionChange = (operationId: string, mode: ConnectionPermissionMode) => {
    if (!connection) return;
    updatePermissions.mutate({ [operationId]: mode });
  };

  return (
    <>
      <TopBar
        title={t('source.jira')}
        leading={
          <IconButton label={t('connections.back')} onClick={() => navigate('/connections')}>
            <Icon name="chevronLeft" />
          </IconButton>
        }
      />
      <AppContent>
        <Page wide align="start">
          {catalog.isPending ? <Spinner /> : null}
          {catalog.isError ? <Alert tone="danger">{t('connections.loadError')}</Alert> : null}
          {errorCode.success ? <Alert tone="danger">{t(errorKeys[errorCode.data])}</Alert> : null}

          <div className={styles.hero}>
            <SourceIcon kind="jira" size="lg" />
            <div className={styles.heroCopy}>
              <Heading as="h2" size="lg">
                {t('source.jira')}
              </Heading>
              <Text size="sm" tone="muted">
                {t('connections.kind.connector')} · {t('connections.vendor.jira')}
              </Text>
              <Text tone="muted">{t('connections.jiraDescription')}</Text>
            </div>
          </div>

          <Tabs
            items={[
              { id: 'overview', label: t('connections.tab.overview') },
              { id: 'permissions', label: t('connections.tab.permissions') },
            ]}
            value={tab}
            onChange={setTab}
          />

          {tab === 'overview' ? (
            <Stack gap={7}>
              {!connection ? (
                <Card>
                  <Stack gap={6}>
                    <Heading as="h3" size="sm">
                      {t('connections.connectTitle', { name: t('source.jira') })}
                    </Heading>
                    <Text tone="muted">{t('connections.connectDescription')}</Text>
                    {catalog.item && !catalog.item.oauthConfigured ? (
                      <Alert tone="danger">{t('connections.error.oauth_not_configured')}</Alert>
                    ) : null}
                    <div>
                      <Button href={connectHref} variant="primary">
                        {t('connections.connect')}
                      </Button>
                    </div>
                  </Stack>
                </Card>
              ) : (
                <Card>
                  <Stack gap={6}>
                    <Stack direction="row" align="between">
                      <Heading as="h3" size="sm">
                        {connected ? t('connections.connected') : t('connections.needsReconnect')}
                      </Heading>
                      <Badge tone={connected ? 'success' : 'danger'}>
                        {connected
                          ? t('connections.status.active')
                          : t('connections.status.invalid')}
                      </Badge>
                    </Stack>
                    <Text>
                      {connection.siteName ?? connection.name}
                      {connection.accountLabel ? ` · ${connection.accountLabel}` : ''}
                    </Text>
                    <Text size="sm" tone="muted">
                      {connection.baseUrl}
                    </Text>
                    {myself.data ? (
                      <Text size="sm" tone="muted">
                        {t('connections.jiraAccount', { name: myself.data.displayName })}
                      </Text>
                    ) : null}
                    {connection.status === 'invalid_credentials' ? (
                      <Alert tone="danger">{t('connections.invalidCredentials')}</Alert>
                    ) : null}
                    {myself.isError && connected ? (
                      <Alert tone="danger">{t('connections.jiraCheckFailed')}</Alert>
                    ) : null}
                    <Stack direction="row" gap={4}>
                      {connection.status === 'invalid_credentials' ? (
                        <Button href={connectHref} variant="primary">
                          {t('connections.reconnect')}
                        </Button>
                      ) : null}
                      <Button
                        variant="danger"
                        onClick={() => disconnect.mutate()}
                        disabled={disconnect.isPending}
                      >
                        {t('connections.disconnect')}
                      </Button>
                    </Stack>
                  </Stack>
                </Card>
              )}
            </Stack>
          ) : null}

          {tab === 'permissions' ? (
            <Stack gap={6}>
              <Text tone="muted">{t('connections.permissionsHint')}</Text>
              {!connection ? (
                <Alert>{t('connections.permissionsNeedConnect')}</Alert>
              ) : (
                <Stack gap={5}>
                  {(catalog.item?.operations ?? []).map((operation) => {
                    const mode = connection.permissions[operation.id] ?? operation.defaultMode;
                    return (
                      <Card compact key={operation.id}>
                        <div className={styles.permissionRow}>
                          <div className={styles.permissionCopy}>
                            <Text weight="medium">
                              {t(
                                operationTitleKey[operation.id] ?? 'connections.operation.unknown',
                              )}
                            </Text>
                            <Text size="sm" tone="muted">
                              {t(operationHintKey[operation.id] ?? 'connections.operation.unknown')}
                            </Text>
                            <Text size="xs" tone="faint">
                              {operation.method} {operation.path}
                            </Text>
                          </div>
                          <Select
                            className={styles.permissionSelect}
                            value={mode}
                            aria-label={t(
                              operationTitleKey[operation.id] ?? 'connections.operation.unknown',
                            )}
                            onChange={(event) =>
                              onPermissionChange(
                                operation.id,
                                event.target.value as ConnectionPermissionMode,
                              )
                            }
                          >
                            <option value="always_allow">
                              {t('connections.permission.alwaysAllow')}
                            </option>
                            <option value="needs_approval">
                              {t('connections.permission.needsApproval')}
                            </option>
                          </Select>
                        </div>
                      </Card>
                    );
                  })}
                </Stack>
              )}
            </Stack>
          ) : null}
        </Page>
      </AppContent>
    </>
  );
}
