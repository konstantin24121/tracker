import { useMemo, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router';
import { ApiRoutes, ConnectionErrorCode, type ConnectionPermissionMode } from '@tacker/shared';
import { ApiError } from '../api/client';
import {
  useConnectSlackToken,
  useConnectionKind,
  useDisconnectConnection,
  usePeopleDirectory,
  useSlackChannels,
  useSlackMyself,
  useStoredSlackData,
  useStoredSourceUsers,
  useSyncSlack,
  useUpdateConnectionPermissions,
} from '../connections/useConnections';
import { NeedsApprovalAlert } from '../connections/NeedsApprovalAlert.js';
import { SlackSyncProgressTable } from '../connections/SyncProgressTable.js';
import { formatDateTime } from '../formatDateTime.js';
import { personFromSlackUser } from '../people/matchPeople.js';
import type { DictionaryKey } from '../locale/dictionary.en.js';
import {
  Alert,
  AppContent,
  Avatar,
  Badge,
  Button,
  Card,
  Divider,
  Fact,
  FactList,
  Field,
  Heading,
  Hero,
  Icon,
  IconButton,
  Identity,
  Input,
  Page,
  PersonAvatar,
  Select,
  SourceIcon,
  Spinner,
  SplitRow,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
  Text,
  TextLink,
  TopBar,
} from '../ui';
import styles from './ConnectionDetailPage.module.css';

const errorKeys: Record<ConnectionErrorCode, DictionaryKey> = {
  oauth_denied: 'connections.slackError.oauth_denied',
  oauth_state_mismatch: 'connections.slackError.oauth_state_mismatch',
  oauth_exchange_failed: 'connections.slackError.oauth_exchange_failed',
  oauth_not_configured: 'connections.slackError.oauth_not_configured',
  oauth_no_site: 'connections.slackError.oauth_no_site',
};

const operationTitleKey: Record<string, DictionaryKey> = {
  'slack.myself': 'connections.operation.slackMyself',
  'slack.listChannels': 'connections.operation.slackListChannels',
  'slack.listMessages': 'connections.operation.slackListMessages',
  'slack.getThread': 'connections.operation.slackGetThread',
  'slack.searchMessages': 'connections.operation.slackSearchMessages',
  'slack.listUsers': 'connections.operation.slackListUsers',
};

const operationHintKey: Record<string, DictionaryKey> = {
  'slack.myself': 'connections.operation.slackMyselfHint',
  'slack.listChannels': 'connections.operation.slackListChannelsHint',
  'slack.listMessages': 'connections.operation.slackListMessagesHint',
  'slack.getThread': 'connections.operation.slackGetThreadHint',
  'slack.searchMessages': 'connections.operation.slackSearchMessagesHint',
  'slack.listUsers': 'connections.operation.slackListUsersHint',
};

export function SlackConnectionDetail() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [tab, setTab] = useState('overview');
  const catalog = useConnectionKind('slack');
  const connection = catalog.item?.connection ?? null;
  const connected = connection?.status === 'active';
  const updatePermissions = useUpdateConnectionPermissions(connection?.id);
  const disconnect = useDisconnectConnection(connection?.id);
  const connectToken = useConnectSlackToken();
  const myself = useSlackMyself(connection?.id, Boolean(connected));
  const channels = useSlackChannels(connection?.id, Boolean(connected));
  const stored = useStoredSlackData(connection?.id);
  const storedUsers = useStoredSourceUsers(connection?.id);
  const people = usePeopleDirectory();
  const sync = useSyncSlack(connection?.id);
  const errorCode = ConnectionErrorCode.safeParse(params.get('connectionError'));
  const [baseUrl, setBaseUrl] = useState('');
  const [apiToken, setApiToken] = useState('');

  const connectHref = useMemo(() => {
    const returnTo = '/connections/slack';
    return `${ApiRoutes.connections.slackOAuthStart}?${new URLSearchParams({ returnTo })}`;
  }, []);

  const onPermissionChange = (operationId: string, mode: ConnectionPermissionMode) => {
    if (!connection) return;
    updatePermissions.mutate({ [operationId]: mode });
  };

  const onConnectToken = (event: FormEvent) => {
    event.preventDefault();
    connectToken.mutate(
      { baseUrl: baseUrl.trim(), apiToken: apiToken.trim() },
      { onSuccess: () => setApiToken('') },
    );
  };

  const needsApproval = sync.error instanceof ApiError && sync.error.code === 'PERMISSION_REQUIRED';
  const channelCount = stored.data?.meta?.channelCount ?? stored.data?.channels.length ?? 0;
  const messageCount = stored.data?.meta?.messageCount ?? stored.data?.messages.length ?? 0;
  const userCount = storedUsers.data?.length ?? 0;
  const lastSync = stored.data?.meta?.syncedAt ?? null;
  const lastUserSync =
    storedUsers.data && storedUsers.data.length > 0
      ? storedUsers.data.reduce(
          (latest, user) => (user.storedAt > latest ? user.storedAt : latest),
          storedUsers.data[0]!.storedAt,
        )
      : lastSync;
  const syncFinished = Boolean(sync.progress) && !sync.isPending && sync.isSuccess;
  const syncFailed = Boolean(sync.progress) && !sync.isPending && sync.isError && !needsApproval;

  const formatSyncedAt = (value: string | null): string =>
    formatDateTime(value, t('connections.synced.never'));

  const tokenError =
    connectToken.error instanceof ApiError && connectToken.error.code === 'INVALID_CREDENTIALS'
      ? t('connections.slackTokenInvalid')
      : connectToken.error instanceof ApiError && connectToken.error.code === 'VALIDATION_FAILED'
        ? t('connections.slackTokenSiteInvalid')
        : connectToken.isError
          ? t('connections.slackTokenFailed')
          : null;

  const storedRow = (count: number) => (
    <Badge tone={count > 0 ? 'success' : 'neutral'}>
      {count > 0 ? t('connections.synced.stored', { count }) : t('connections.synced.empty')}
    </Badge>
  );

  return (
    <>
      <TopBar
        title={t('source.slack')}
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

          <Hero
            leading={<SourceIcon kind="slack" size="lg" />}
            title={t('source.slack')}
            meta={`${t('connections.kind.connector')} · ${t('connections.vendor.slack')}`}
            description={t('connections.slackDescription')}
          />

          <Tabs
            items={[
              { id: 'overview', label: t('connections.tab.overview') },
              { id: 'permissions', label: t('connections.tab.permissions') },
              { id: 'synced', label: t('connections.tab.synced') },
            ]}
            value={tab}
            onChange={setTab}
          />

          {tab === 'overview' ? (
            <Stack gap={7}>
              {!connection || connection.status === 'invalid_credentials' ? (
                <Card>
                  <Stack gap={6}>
                    <Heading as="h3" size="sm">
                      {connection
                        ? t('connections.reconnect')
                        : t('connections.connectTitle', { name: t('source.slack') })}
                    </Heading>
                    <Text tone="muted">{t('connections.slackTokenDescription')}</Text>
                    {connection?.status === 'invalid_credentials' ? (
                      <Alert tone="danger">{t('connections.slackInvalidCredentials')}</Alert>
                    ) : null}
                    {tokenError ? <Alert tone="danger">{tokenError}</Alert> : null}
                    <form onSubmit={onConnectToken}>
                      <Stack gap={6}>
                        <Field
                          label={t('connections.slackTokenSite')}
                          hint={t('connections.slackTokenSiteHint')}
                        >
                          <Input
                            type="url"
                            name="baseUrl"
                            autoComplete="url"
                            placeholder="https://your-workspace.slack.com"
                            value={baseUrl}
                            onChange={(event) => setBaseUrl(event.target.value)}
                            required
                          />
                        </Field>
                        <Field
                          label={t('connections.slackTokenValue')}
                          hint={t('connections.slackTokenValueHint')}
                        >
                          <Input
                            type="password"
                            name="apiToken"
                            autoComplete="off"
                            value={apiToken}
                            onChange={(event) => setApiToken(event.target.value)}
                            required
                          />
                        </Field>
                        <div>
                          <Button type="submit" variant="primary" disabled={connectToken.isPending}>
                            {connectToken.isPending
                              ? t('connections.tokenConnecting')
                              : t('connections.connect')}
                          </Button>
                        </div>
                      </Stack>
                    </form>
                    {catalog.item?.oauthConfigured ? (
                      <Stack gap={4}>
                        <Text size="sm" tone="muted">
                          {t('connections.slackOauthAlternative')}
                        </Text>
                        <div>
                          <Button href={connectHref}>{t('connections.connectSlackOauth')}</Button>
                        </div>
                      </Stack>
                    ) : null}
                  </Stack>
                </Card>
              ) : null}

              {connection && connection.status !== 'invalid_credentials' ? (
                <Card>
                  <Stack gap={7}>
                    <Stack direction="row" align="start" justify="between" wrap>
                      <Identity
                        leading={<SourceIcon kind="slack" size="lg" />}
                        title={
                          <Heading as="h3" size="sm">
                            {connection.siteName ?? connection.name}
                          </Heading>
                        }
                        subtitle={
                          connected ? t('connections.connected') : t('connections.needsReconnect')
                        }
                      />
                      <Badge tone={connected ? 'success' : 'danger'}>
                        {connected
                          ? t('connections.status.active')
                          : t('connections.status.invalid')}
                      </Badge>
                    </Stack>

                    {myself.data && connection ? (
                      <Identity
                        leading={
                          <PersonAvatar
                            size="md"
                            person={personFromSlackUser(
                              connection.id,
                              myself.data,
                              people.data?.byIdentity ?? new Map(),
                            )}
                          />
                        }
                        title={myself.data.displayName}
                        subtitle={
                          myself.data.email ??
                          (myself.data.username ? `@${myself.data.username}` : null) ??
                          connection.accountLabel ??
                          t('connections.fact.account')
                        }
                      />
                    ) : connection.accountLabel ? (
                      <Identity
                        leading={<Avatar name={connection.accountLabel} />}
                        title={connection.accountLabel}
                        subtitle={t('connections.fact.account')}
                      />
                    ) : null}

                    {myself.isError && connected ? (
                      <Alert tone="danger">{t('connections.slackCheckFailed')}</Alert>
                    ) : null}

                    <Divider />

                    <FactList>
                      <Fact label={t('connections.fact.site')}>
                        <TextLink
                          weight="regular"
                          href={connection.baseUrl}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {connection.baseUrl.replace(/^https:\/\//, '')}
                        </TextLink>
                      </Fact>
                      <Fact label={t('connections.fact.access')}>
                        {connection.authMethod === 'oauth'
                          ? t('connections.authMethod.slackOauth')
                          : t('connections.authMethod.userToken')}
                      </Fact>
                      {myself.data?.timeZone ? (
                        <Fact label={t('connections.fact.timezone')}>{myself.data.timeZone}</Fact>
                      ) : null}
                      {channels.data ? (
                        <Fact label={t('connections.fact.channels')}>
                          {t('connections.fact.projectsValue', {
                            count: channels.data.channels.length,
                          })}
                        </Fact>
                      ) : null}
                      {stored.isLoading ? null : (
                        <Fact label={t('connections.fact.messages')}>
                          {stored.data?.meta
                            ? t('connections.fact.messagesValue', {
                                count: stored.data.meta.messageCount,
                              })
                            : t('connections.fact.issuesEmpty')}
                        </Fact>
                      )}
                    </FactList>

                    <Stack direction="row" align="between" wrap>
                      <Button href={connection.baseUrl} target="_blank" rel="noreferrer">
                        {t('connections.openSlack')}
                      </Button>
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
              ) : null}
            </Stack>
          ) : null}

          {tab === 'synced' ? (
            <Stack gap={6}>
              <Stack direction="row" align="between">
                <Text tone="muted">{t('connections.slackSynced.hint')}</Text>
                {connected ? (
                  <Button
                    variant="primary"
                    onClick={() => sync.mutate(needsApproval)}
                    disabled={sync.isPending}
                  >
                    {sync.isPending
                      ? t('connections.synced.resyncing')
                      : t('connections.synced.resync')}
                  </Button>
                ) : null}
              </Stack>
              {!connected ? (
                <Alert>{t('connections.slackSynced.needConnect')}</Alert>
              ) : (
                <Stack gap={5}>
                  {needsApproval ? (
                    <NeedsApprovalAlert
                      message={t('tasks.slackNeedsApproval')}
                      onApprove={() => sync.mutate(true)}
                    />
                  ) : null}
                  {sync.isError && !needsApproval ? (
                    <Alert tone="danger">{t('tasks.slackSyncFailed')}</Alert>
                  ) : null}
                  {sync.progress ? (
                    <SlackSyncProgressTable
                      progress={sync.progress}
                      finished={syncFinished}
                      failed={syncFailed}
                      syncedAt={sync.data?.syncedAt ?? lastSync}
                    />
                  ) : null}
                  <Table>
                    <TableHead>
                      <TableRow>
                        <TableHeader>{t('connections.synced.column.data')}</TableHeader>
                        <TableHeader>{t('connections.synced.column.status')}</TableHeader>
                        <TableHeader>{t('connections.synced.column.lastSync')}</TableHeader>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      <TableRow>
                        <TableCell>{t('connections.synced.channels')}</TableCell>
                        <TableCell>{storedRow(channelCount)}</TableCell>
                        <TableCell muted>{formatSyncedAt(lastSync)}</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell>{t('connections.synced.messages')}</TableCell>
                        <TableCell>{storedRow(messageCount)}</TableCell>
                        <TableCell muted>{formatSyncedAt(lastSync)}</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell>{t('connections.synced.users')}</TableCell>
                        <TableCell>{storedRow(userCount)}</TableCell>
                        <TableCell muted>{formatSyncedAt(lastUserSync)}</TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </Stack>
              )}
            </Stack>
          ) : null}

          {tab === 'permissions' ? (
            <Stack gap={6}>
              <Text tone="muted">{t('connections.slackPermissionsHint')}</Text>
              {!connection ? (
                <Alert>{t('connections.slackPermissionsNeedConnect')}</Alert>
              ) : (
                <Stack gap={5}>
                  {(catalog.item?.operations ?? []).map((operation) => {
                    const mode = connection.permissions[operation.id] ?? operation.defaultMode;
                    return (
                      <Card compact key={operation.id}>
                        <SplitRow
                          title={t(
                            operationTitleKey[operation.id] ?? 'connections.operation.unknown',
                          )}
                          description={t(
                            operationHintKey[operation.id] ?? 'connections.operation.unknown',
                          )}
                          hint={`${operation.method} ${operation.path}`}
                          trailing={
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
                          }
                        />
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
