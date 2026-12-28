import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { type ConnectionPermissionMode } from '@tacker/shared';
import { ApiError } from '../api/client';
import {
  useConnectGitLabToken,
  useConnectionKind,
  useDisconnectConnection,
  useGitLabMyself,
  useGitLabProjects,
  usePeopleDirectory,
  useStoredGitLabData,
  useStoredSourceUsers,
  useSyncGitLab,
  useUpdateConnectionPermissions,
} from '../connections/useConnections';
import { NeedsApprovalAlert } from '../connections/NeedsApprovalAlert.js';
import { GitLabSyncProgressTable } from '../connections/SyncProgressTable.js';
import { formatDateTime } from '../formatDateTime.js';
import { personFromGitLabUser } from '../people/matchPeople.js';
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

const operationTitleKey: Record<string, DictionaryKey> = {
  'gitlab.myself': 'connections.operation.gitlabMyself',
  'gitlab.listProjects': 'connections.operation.gitlabListProjects',
  'gitlab.listBranches': 'connections.operation.gitlabListBranches',
  'gitlab.listMergeRequests': 'connections.operation.gitlabListMergeRequests',
  'gitlab.getMergeRequest': 'connections.operation.gitlabGetMergeRequest',
  'gitlab.listPipelines': 'connections.operation.gitlabListPipelines',
  'gitlab.listUsers': 'connections.operation.gitlabListUsers',
};

const operationHintKey: Record<string, DictionaryKey> = {
  'gitlab.myself': 'connections.operation.gitlabMyselfHint',
  'gitlab.listProjects': 'connections.operation.gitlabListProjectsHint',
  'gitlab.listBranches': 'connections.operation.gitlabListBranchesHint',
  'gitlab.listMergeRequests': 'connections.operation.gitlabListMergeRequestsHint',
  'gitlab.getMergeRequest': 'connections.operation.gitlabGetMergeRequestHint',
  'gitlab.listPipelines': 'connections.operation.gitlabListPipelinesHint',
  'gitlab.listUsers': 'connections.operation.gitlabListUsersHint',
};

export function GitLabConnectionDetail() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [tab, setTab] = useState('overview');
  const catalog = useConnectionKind('gitlab');
  const connection = catalog.item?.connection ?? null;
  const connected = connection?.status === 'active';
  const updatePermissions = useUpdateConnectionPermissions(connection?.id);
  const disconnect = useDisconnectConnection(connection?.id);
  const connectToken = useConnectGitLabToken();
  const myself = useGitLabMyself(connection?.id, Boolean(connected));
  const projects = useGitLabProjects(connection?.id, Boolean(connected));
  const stored = useStoredGitLabData(connection?.id);
  const storedUsers = useStoredSourceUsers(connection?.id);
  const people = usePeopleDirectory();
  const sync = useSyncGitLab(connection?.id);
  const [baseUrl, setBaseUrl] = useState('');
  const [apiToken, setApiToken] = useState('');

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
  const projectCount = stored.data?.meta?.projectCount ?? stored.data?.projects.length ?? 0;
  const branchCount = stored.data?.meta?.branchCount ?? stored.data?.branches.length ?? 0;
  const mergeRequestCount =
    stored.data?.meta?.mergeRequestCount ?? stored.data?.mergeRequests.length ?? 0;
  const pipelineCount = stored.data?.meta?.pipelineCount ?? stored.data?.pipelines.length ?? 0;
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
      ? t('connections.gitlabTokenInvalid')
      : connectToken.error instanceof ApiError && connectToken.error.code === 'VALIDATION_FAILED'
        ? t('connections.gitlabTokenSiteInvalid')
        : connectToken.isError
          ? t('connections.gitlabTokenFailed')
          : null;

  const storedRow = (count: number) => (
    <Badge tone={count > 0 ? 'success' : 'neutral'}>
      {count > 0 ? t('connections.synced.stored', { count }) : t('connections.synced.empty')}
    </Badge>
  );

  return (
    <>
      <TopBar
        title={t('source.gitlab')}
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

          <Hero
            leading={<SourceIcon kind="gitlab" size="lg" />}
            title={t('source.gitlab')}
            meta={`${t('connections.kind.connector')} · ${t('connections.vendor.gitlab')}`}
            description={t('connections.gitlabDescription')}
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
                        : t('connections.connectTitle', { name: t('source.gitlab') })}
                    </Heading>
                    <Text tone="muted">{t('connections.gitlabTokenDescription')}</Text>
                    {connection?.status === 'invalid_credentials' ? (
                      <Alert tone="danger">{t('connections.gitlabInvalidCredentials')}</Alert>
                    ) : null}
                    {tokenError ? <Alert tone="danger">{tokenError}</Alert> : null}
                    <form onSubmit={onConnectToken}>
                      <Stack gap={6}>
                        <Field
                          label={t('connections.gitlabTokenSite')}
                          hint={t('connections.gitlabTokenSiteHint')}
                        >
                          <Input
                            type="url"
                            name="baseUrl"
                            autoComplete="url"
                            placeholder="https://gitlab.example.com"
                            value={baseUrl}
                            onChange={(event) => setBaseUrl(event.target.value)}
                            required
                          />
                        </Field>
                        <Field
                          label={t('connections.gitlabTokenValue')}
                          hint={t('connections.gitlabTokenValueHint')}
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
                  </Stack>
                </Card>
              ) : null}

              {connection && connection.status !== 'invalid_credentials' ? (
                <Card>
                  <Stack gap={7}>
                    <Stack direction="row" align="start" justify="between" wrap>
                      <Identity
                        leading={<SourceIcon kind="gitlab" size="lg" />}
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
                            person={personFromGitLabUser(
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
                      <Alert tone="danger">{t('connections.gitlabCheckFailed')}</Alert>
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
                        {t('connections.authMethod.personalAccessToken')}
                      </Fact>
                      {projects.data ? (
                        <Fact label={t('connections.fact.projects')}>
                          {t('connections.fact.projectsValue', {
                            count: projects.data.projects.length,
                          })}
                        </Fact>
                      ) : null}
                      {stored.isLoading ? null : (
                        <Fact label={t('connections.fact.mergeRequests')}>
                          {stored.data?.meta
                            ? t('connections.fact.mergeRequestsValue', {
                                count: stored.data.meta.mergeRequestCount,
                              })
                            : t('connections.fact.issuesEmpty')}
                        </Fact>
                      )}
                    </FactList>

                    <Stack direction="row" align="between" wrap>
                      <Button href={connection.baseUrl} target="_blank" rel="noreferrer">
                        {t('connections.openGitLab')}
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
                <Text tone="muted">{t('connections.gitlabSynced.hint')}</Text>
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
                <Alert>{t('connections.gitlabSynced.needConnect')}</Alert>
              ) : (
                <Stack gap={5}>
                  {needsApproval ? (
                    <NeedsApprovalAlert
                      message={t('tasks.gitlabNeedsApproval')}
                      onApprove={() => sync.mutate(true)}
                    />
                  ) : null}
                  {sync.isError && !needsApproval ? (
                    <Alert tone="danger">{t('tasks.gitlabSyncFailed')}</Alert>
                  ) : null}
                  {sync.progress ? (
                    <GitLabSyncProgressTable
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
                        <TableCell>{t('connections.synced.repositories')}</TableCell>
                        <TableCell>{storedRow(projectCount)}</TableCell>
                        <TableCell muted>{formatSyncedAt(lastSync)}</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell>{t('connections.synced.branches')}</TableCell>
                        <TableCell>{storedRow(branchCount)}</TableCell>
                        <TableCell muted>{formatSyncedAt(lastSync)}</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell>{t('connections.synced.mergeRequests')}</TableCell>
                        <TableCell>{storedRow(mergeRequestCount)}</TableCell>
                        <TableCell muted>{formatSyncedAt(lastSync)}</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell>{t('connections.synced.builds')}</TableCell>
                        <TableCell>{storedRow(pipelineCount)}</TableCell>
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
              <Text tone="muted">{t('connections.gitlabPermissionsHint')}</Text>
              {!connection ? (
                <Alert>{t('connections.gitlabPermissionsNeedConnect')}</Alert>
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
