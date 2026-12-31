import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import type { AgentCatalogItem, AgentKind } from '@tacker/shared';
import { useAgentsCatalog } from '../agents/useAgents';
import type { DictionaryKey } from '../locale/dictionary.en.js';
import {
  AgentIcon,
  Alert,
  AppContent,
  Badge,
  ConnectionRow,
  EmptyState,
  Page,
  SearchField,
  Section,
  Spinner,
  Text,
  TopBar,
} from '../ui';

const catalogKinds: AgentKind[] = ['claude', 'cursor', 'openai'];

const catalogCopy: Record<
  AgentKind,
  { title: DictionaryKey; vendor: DictionaryKey; summary: DictionaryKey }
> = {
  claude: {
    title: 'agent.claude',
    vendor: 'agents.vendor.claude',
    summary: 'agents.claudeSummary',
  },
  cursor: {
    title: 'agent.cursor',
    vendor: 'agents.vendor.cursor',
    summary: 'agents.cursorSummary',
  },
  openai: {
    title: 'agent.openai',
    vendor: 'agents.vendor.openai',
    summary: 'agents.openaiSummary',
  },
};

function matchesQuery(item: AgentCatalogItem, query: string, t: (key: DictionaryKey) => string) {
  const copy = catalogCopy[item.kind];
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return [t(copy.title), t(copy.vendor), t(copy.summary)].join(' ').toLowerCase().includes(needle);
}

export function AgentsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const catalog = useAgentsCatalog();
  const [query, setQuery] = useState('');
  const items = (catalog.data?.items ?? []).filter((item) => catalogKinds.includes(item.kind));
  const visible = useMemo(
    () => items.filter((item) => matchesQuery(item, query, t)),
    [items, query, t],
  );

  return (
    <>
      <TopBar title={t('home.section.agents')} />
      <AppContent>
        <Page wide align="start">
          <Text tone="muted">{t('agents.intro')}</Text>
          <SearchField
            placeholder={t('agents.search')}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          {catalog.isPending ? <Spinner /> : null}
          {catalog.isError ? <Alert tone="danger">{t('agents.loadError')}</Alert> : null}
          {items.length > 0 ? (
            <Section title={t('agents.your')}>
              {visible.length > 0 ? (
                visible.map((item) => {
                  const copy = catalogCopy[item.kind];
                  const connected = item.connection?.status === 'active';
                  const invalid = item.connection?.status === 'invalid_credentials';
                  return (
                    <ConnectionRow
                      key={item.kind}
                      leading={<AgentIcon kind={item.kind} />}
                      title={t(copy.title)}
                      meta={`${t('agents.kind.provider')} · ${t(copy.vendor)}`}
                      description={
                        item.kind === 'cursor' && item.connection?.accountLabel
                          ? `${t(copy.summary)} ${item.connection.accountLabel}`
                          : t(copy.summary)
                      }
                      status={
                        connected ? (
                          <Badge tone="success">{t('connections.connected')}</Badge>
                        ) : invalid ? (
                          <Badge tone="danger">{t('connections.needsReconnect')}</Badge>
                        ) : null
                      }
                      onClick={() => navigate(`/agents/${item.kind}`)}
                    />
                  );
                })
              ) : (
                <EmptyState
                  icon="search"
                  title={t('agents.emptySearch')}
                  description={t('agents.emptySearchHint')}
                />
              )}
            </Section>
          ) : null}
        </Page>
      </AppContent>
    </>
  );
}
