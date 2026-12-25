import { useMemo, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import {
  ApiRoutes,
  ConnectionErrorCode,
  SourceKind,
  type ConnectionPermissionMode,
} from '@tacker/shared';
import { ApiError } from '../api/client';
import {
  useConnectJiraToken,
  useConnectionKind,
  useDisconnectConnection,
  useJiraMyself,
  useJiraProjects,
  usePeopleDirectory,
  useStoredJiraIssues,
  useStoredSourceUsers,
  useSyncJiraIssues,
  useUpdateConnectionPermissions,
} from '../connections/useConnections';
import { SyncProgressTable } from '../connections/SyncProgressTable.js';
import { personFromJiraUser } from '../people/matchPeople.js';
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
  Icon,
  IconButton,
  Input,
  Page,
  PersonAvatar,
  Select,
  SourceIcon,
  Spinner,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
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
  'jira.listIssues': 'connections.operation.jiraListIssues',
  'jira.listUsers': 'connections.operation.jiraListUsers',
};

const operationHintKey: Record<string, DictionaryKey> = {
  'jira.myself': 'connections.operation.jiraMyselfHint',
  'jira.listProjects': 'connections.operation.jiraListProjectsHint',
  'jira.getIssue': 'connections.operation.jiraGetIssueHint',
  'jira.searchIssues': 'connections.operation.jiraSearchIssuesHint',
  'jira.listIssues': 'connections.operation.jiraListIssuesHint',
  'jira.listUsers': 'connections.operation.jiraListUsersHint',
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
  const connectToken = useConnectJiraToken();
  const myself = useJiraMyself(connection?.id, Boolean(connected && kind.data === 'jira'));
  const projects = useJiraProjects(connection?.id, Boolean(connected && kind.data === 'jira'));
  const storedIssues = useStoredJiraIssues(connection?.id);
  const storedUsers = useStoredSourceUsers(connection?.id);
  const people = usePeopleDirectory();
  const sync = useSyncJiraIssues(connection?.id);
  const errorCode = ConnectionErrorCode.safeParse(params.get('connectionError'));
  const [baseUrl, setBaseUrl] = useState('');
  const [email, setEmail] = useState('');
  const [apiToken, setApiToken] = useState('');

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

  const onConnectToken = (event: FormEvent) => {
    event.preventDefault();
    connectToken.mutate(
      { baseUrl: baseUrl.trim(), email: email.trim(), apiToken: apiToken.trim() },
      { onSuccess: () => setApiToken('') },
    );
  };

  const needsApproval = sync.error instanceof ApiError && sync.error.code === 'PERMISSION_REQUIRED';
  const issueCount = storedIssues.data?.meta?.issueCount ?? storedIssues.data?.issues.length ?? 0;
  const userCount = storedUsers.data?.length ?? 0;
  const lastIssueSync = storedIssues.data?.meta?.syncedAt ?? null;
  const lastUserSync =
    storedUsers.data && storedUsers.data.length > 0
      ? storedUsers.data.reduce(
          (latest, user) => (user.storedAt > latest ? user.storedAt : latest),
          storedUsers.data[0]!.storedAt,
        )
      : lastIssueSync;
  const syncFinished = Boolean(sync.progress) && !sync.isPending && sync.isSuccess;
  const syncFailed = Boolean(sync.progress) && !sync.isPending && sync.isError && !needsApproval;

  const formatSyncedAt = (value: string | null): string => {
    if (!value) return t('connections.synced.never');
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date);
  };

  const tokenError =
    connectToken.error instanceof ApiError && connectToken.error.code === 'INVALID_CREDENTIALS'
      ? t('connections.tokenInvalid')
      : connectToken.error instanceof ApiError && connectToken.error.code === 'VALIDATION_FAILED'
        ? t('connections.tokenSiteInvalid')
        : connectToken.isError
          ? t('connections.tokenFailed')
          : null;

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
                        : t('connections.connectTitle', { name: t('source.jira') })}
                    </Heading>
                    <Text tone="muted">{t('connections.tokenDescription')}</Text>
                    {connection?.status === 'invalid_credentials' ? (
                      <Alert tone="danger">{t('connections.invalidCredentials')}</Alert>
                    ) : null}
                    {tokenError ? <Alert tone="danger">{tokenError}</Alert> : null}
                    <form onSubmit={onConnectToken}>
                      <Stack gap={6}>
                        <Field
                          label={t('connections.tokenSite')}
                          hint={t('connections.tokenSiteHint')}
                        >
                          <Input
                            type="url"
                            name="baseUrl"
                            autoComplete="url"
                            placeholder="https://your-domain.atlassian.net"
                            value={baseUrl}
                            onChange={(event) => setBaseUrl(event.target.value)}
                            required
                          />
                        </Field>
                        <Field label={t('connections.tokenEmail')}>
                          <Input
                            type="email"
                            name="email"
                            autoComplete="username"
                            value={email}
                            onChange={(event) => setEmail(event.target.value)}
                            required
                          />
                        </Field>
                        <Field
                          label={t('connections.tokenValue')}
                          hint={t('connections.tokenValueHint')}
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
                          {t('connections.oauthAlternative')}
                        </Text>
                        <div>
                          <Button href={connectHref}>{t('connections.connectOauth')}</Button>
                        </div>
                      </Stack>
                    ) : null}
                  </Stack>
                </Card>
              ) : null}

              {connection && connection.status !== 'invalid_credentials' ? (
                <Card>
                  <div className={styles.accountCard}>
                    <div className={styles.accountHeader}>
                      <div className={styles.accountIdentity}>
                        <SourceIcon kind="jira" size="lg" />
                        <div className={styles.accountCopy}>
                          <Heading as="h3" size="sm">
                            {connection.siteName ?? connection.name}
                          </Heading>
                          <Text size="sm" tone="muted">
                            {connected
                              ? t('connections.connected')
                              : t('connections.needsReconnect')}
                          </Text>
                        </div>
                      </div>
                      <Badge tone={connected ? 'success' : 'danger'}>
                        {connected
                          ? t('connections.status.active')
                          : t('connections.status.invalid')}
                      </Badge>
                    </div>

                    {myself.data && connection ? (
                      <div className={styles.accountIdentity}>
                        <PersonAvatar
                          size="md"
                          person={personFromJiraUser(
                            connection.id,
                            myself.data,
                            people.data?.byIdentity ?? new Map(),
                          )}
                        />
                        <div className={styles.accountCopy}>
                          <Text weight="medium">{myself.data.displayName}</Text>
                          <Text size="sm" tone="muted">
                            {myself.data.emailAddress ??
                              connection.accountLabel ??
                              t('connections.fact.account')}
                          </Text>
                        </div>
                      </div>
                    ) : connection.accountLabel ? (
                      <div className={styles.accountIdentity}>
                        <Avatar name={connection.accountLabel} />
                        <div className={styles.accountCopy}>
                          <Text weight="medium">{connection.accountLabel}</Text>
                          <Text size="sm" tone="muted">
                            {t('connections.fact.account')}
                          </Text>
                        </div>
                      </div>
                    ) : null}

                    {myself.isError && connected ? (
                      <Alert tone="danger">{t('connections.jiraCheckFailed')}</Alert>
                    ) : null}

                    <Divider />

                    <FactList>
                      <Fact label={t('connections.fact.site')}>
                        <a
                          className={styles.siteLink}
                          href={connection.baseUrl}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {connection.baseUrl.replace(/^https:\/\//, '')}
                        </a>
                      </Fact>
                      <Fact label={t('connections.fact.access')}>
                        {connection.authMethod === 'api_token'
                          ? t('connections.authMethod.apiToken')
                          : t('connections.authMethod.oauth')}
                      </Fact>
                      {myself.data?.timeZone ? (
                        <Fact label={t('connections.fact.timezone')}>{myself.data.timeZone}</Fact>
                      ) : null}
                      {projects.data ? (
                        <Fact label={t('connections.fact.projects')}>
                          {t('connections.fact.projectsValue', {
                            count: projects.data.projects.length,
                          })}
                        </Fact>
                      ) : null}
                      {storedIssues.isLoading ? null : (
                        <Fact label={t('connections.fact.issues')}>
                          {storedIssues.data?.meta
                            ? t('connections.fact.issuesValue', {
                                count: storedIssues.data.meta.issueCount,
                              })
                            : t('connections.fact.issuesEmpty')}
                        </Fact>
                      )}
                    </FactList>

                    <div className={styles.accountActions}>
                      <div className={styles.accountLinks}>
                        <Button href={connection.baseUrl} target="_blank" rel="noreferrer">
                          {t('connections.openSite')}
                        </Button>
                      </div>
                      <Button
                        variant="danger"
                        onClick={() => disconnect.mutate()}
                        disabled={disconnect.isPending}
                      >
                        {t('connections.disconnect')}
                      </Button>
                    </div>
                  </div>
                </Card>
              ) : null}
            </Stack>
          ) : null}

          {tab === 'synced' ? (
            <Stack gap={6}>
              <Stack direction="row" align="between">
                <Text tone="muted">{t('connections.synced.hint')}</Text>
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
                <Alert>{t('connections.synced.needConnect')}</Alert>
              ) : (
                <Stack gap={5}>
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
                  {sync.progress ? (
                    <SyncProgressTable
                      progress={sync.progress}
                      finished={syncFinished}
                      failed={syncFailed}
                      syncedAt={sync.data?.syncedAt ?? lastIssueSync}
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
                        <TableCell>{t('connections.synced.tasks')}</TableCell>
                        <TableCell>
                          <Badge tone={issueCount > 0 ? 'success' : 'neutral'}>
                            {issueCount > 0
                              ? t('connections.synced.stored', { count: issueCount })
                              : t('connections.synced.empty')}
                          </Badge>
                        </TableCell>
                        <TableCell muted>{formatSyncedAt(lastIssueSync)}</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell>{t('connections.synced.users')}</TableCell>
                        <TableCell>
                          <Badge tone={userCount > 0 ? 'success' : 'neutral'}>
                            {userCount > 0
                              ? t('connections.synced.stored', { count: userCount })
                              : t('connections.synced.empty')}
                          </Badge>
                        </TableCell>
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
