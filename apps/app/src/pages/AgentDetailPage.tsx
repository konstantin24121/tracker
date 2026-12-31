import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router';
import { AgentKind } from '@tacker/shared';
import { ApiError } from '../api/client';
import { useAgentKind, useConnectAgentToken, useDisconnectAgent } from '../agents/useAgents';
import { formatDateTime } from '../formatDateTime.js';
import type { DictionaryKey } from '../locale/dictionary.en.js';
import {
  AgentIcon,
  Alert,
  AppContent,
  Badge,
  Button,
  Card,
  Fact,
  FactList,
  Field,
  Heading,
  Hero,
  Icon,
  IconButton,
  Input,
  Page,
  Spinner,
  Stack,
  Text,
  TopBar,
} from '../ui';

const copy: Record<
  AgentKind,
  {
    title: DictionaryKey;
    vendor: DictionaryKey;
    description: DictionaryKey;
    tokenHint: DictionaryKey;
  }
> = {
  claude: {
    title: 'agent.claude',
    vendor: 'agents.vendor.claude',
    description: 'agents.claudeDescription',
    tokenHint: 'agents.claudeTokenHint',
  },
  cursor: {
    title: 'agent.cursor',
    vendor: 'agents.vendor.cursor',
    description: 'agents.cursorDescription',
    tokenHint: 'agents.cursorTokenHint',
  },
  openai: {
    title: 'agent.openai',
    vendor: 'agents.vendor.openai',
    description: 'agents.openaiDescription',
    tokenHint: 'agents.openaiTokenHint',
  },
};

export function AgentDetailPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { kind: rawKind } = useParams();
  const parsed = AgentKind.safeParse(rawKind);
  const kind = parsed.success ? parsed.data : null;
  const catalog = useAgentKind(kind ?? 'claude');
  const connection = catalog.item?.connection ?? null;
  const connected = connection?.status === 'active';
  const connectToken = useConnectAgentToken(kind ?? 'claude');
  const disconnect = useDisconnectAgent(connection?.id);
  const [apiToken, setApiToken] = useState('');
  const [baseUrl, setBaseUrl] = useState('');

  useEffect(() => {
    setApiToken('');
    setBaseUrl('');
  }, [kind]);

  if (!kind) {
    return (
      <>
        <TopBar
          title={t('home.section.agents')}
          leading={
            <IconButton label={t('agents.back')} onClick={() => navigate('/agents')}>
              <Icon name="chevronLeft" />
            </IconButton>
          }
        />
        <AppContent>
          <Page>
            <Alert tone="danger">{t('agents.unknown')}</Alert>
          </Page>
        </AppContent>
      </>
    );
  }

  const labels = copy[kind];
  const tokenError =
    connectToken.error instanceof ApiError && connectToken.error.code === 'INVALID_CREDENTIALS'
      ? t('agents.tokenInvalid')
      : connectToken.error instanceof ApiError && connectToken.error.code === 'VALIDATION_FAILED'
        ? t('agents.tokenSiteInvalid')
        : connectToken.isError
          ? t('agents.tokenFailed')
          : null;

  const onConnectToken = (event: FormEvent) => {
    event.preventDefault();
    connectToken.mutate(
      {
        apiToken: apiToken.trim(),
        ...(kind === 'openai' && baseUrl.trim() ? { baseUrl: baseUrl.trim() } : {}),
      },
      { onSuccess: () => setApiToken('') },
    );
  };

  return (
    <>
      <TopBar
        title={t(labels.title)}
        leading={
          <IconButton label={t('agents.back')} onClick={() => navigate('/agents')}>
            <Icon name="chevronLeft" />
          </IconButton>
        }
      />
      <AppContent>
        <Page wide align="start">
          {catalog.isPending ? <Spinner /> : null}
          {catalog.isError ? <Alert tone="danger">{t('agents.loadError')}</Alert> : null}

          <Hero
            leading={<AgentIcon kind={kind} size="lg" />}
            title={
              <Stack direction="row" gap={4} wrap>
                <Heading as="h2" size="lg">
                  {t(labels.title)}
                </Heading>
                {connected ? <Badge tone="success">{t('connections.status.active')}</Badge> : null}
              </Stack>
            }
            meta={`${t('agents.kind.provider')} · ${t(labels.vendor)}`}
            description={t(labels.description)}
          />

          <Stack gap={7}>
            {!connection || connection.status === 'invalid_credentials' ? (
              <Card>
                <Stack gap={6}>
                  <Heading as="h3" size="sm">
                    {connection
                      ? t('connections.reconnect')
                      : t('connections.connectTitle', { name: t(labels.title) })}
                  </Heading>
                  <Text tone="muted">{t(labels.tokenHint)}</Text>
                  {connection?.status === 'invalid_credentials' ? (
                    <Alert tone="danger">{t('agents.invalidCredentials')}</Alert>
                  ) : null}
                  {tokenError ? <Alert tone="danger">{tokenError}</Alert> : null}
                  <form onSubmit={onConnectToken}>
                    <Stack gap={6}>
                      {kind === 'openai' ? (
                        <Field
                          label={t('agents.openaiBaseUrl')}
                          hint={t('agents.openaiBaseUrlHint')}
                        >
                          <Input
                            type="url"
                            name="baseUrl"
                            autoComplete="url"
                            placeholder="https://api.openai.com/v1"
                            value={baseUrl}
                            onChange={(event) => setBaseUrl(event.target.value)}
                          />
                        </Field>
                      ) : null}
                      <Field label={t('agents.tokenValue')} hint={t(labels.tokenHint)}>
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
                  <FactList columns={4}>
                    <Fact label={t('agents.fact.api')}>{connection.baseUrl}</Fact>
                    {connection.model ? (
                      <Fact label={t('agents.fact.model')}>{connection.model}</Fact>
                    ) : null}
                    <Fact label={t('connections.fact.access')}>
                      {t('agents.authMethod.apiToken')}
                    </Fact>
                    <Fact label={t('agents.fact.connectedAt')}>
                      {formatDateTime(connection.createdAt)}
                    </Fact>
                  </FactList>
                  <div>
                    <Button onClick={() => disconnect.mutate()} disabled={disconnect.isPending}>
                      {t('connections.disconnect')}
                    </Button>
                  </div>
                </Stack>
              </Card>
            ) : null}
          </Stack>
        </Page>
      </AppContent>
    </>
  );
}
