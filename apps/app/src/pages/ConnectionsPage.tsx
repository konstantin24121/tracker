import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import type { ConnectionCatalogItem, SourceKind } from '@tacker/shared';
import { useConnectionsCatalog } from '../connections/useConnections';
import type { DictionaryKey } from '../locale/dictionary.en.js';
import {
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

const catalogKinds: SourceKind[] = ['jira', 'gitlab'];

const catalogCopy: Record<
  'jira' | 'gitlab',
  { title: DictionaryKey; vendor: DictionaryKey; summary: DictionaryKey }
> = {
  jira: {
    title: 'source.jira',
    vendor: 'connections.vendor.jira',
    summary: 'connections.jiraSummary',
  },
  gitlab: {
    title: 'source.gitlab',
    vendor: 'connections.vendor.gitlab',
    summary: 'connections.gitlabSummary',
  },
};

function matchesQuery(
  item: ConnectionCatalogItem,
  query: string,
  t: (key: DictionaryKey) => string,
) {
  if (item.kind !== 'jira' && item.kind !== 'gitlab') return false;
  const copy = catalogCopy[item.kind];
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return [t(copy.title), t(copy.vendor), t(copy.summary)].join(' ').toLowerCase().includes(needle);
}

export function ConnectionsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const catalog = useConnectionsCatalog();
  const [query, setQuery] = useState('');
  const items = (catalog.data?.items ?? []).filter(
    (item): item is ConnectionCatalogItem & { kind: 'jira' | 'gitlab' } =>
      catalogKinds.includes(item.kind),
  );
  const visible = useMemo(
    () => items.filter((item) => matchesQuery(item, query, t)),
    [items, query, t],
  );

  return (
    <>
      <TopBar title={t('home.section.connections')} />
      <AppContent>
        <Page wide align="start">
          <Text tone="muted">{t('connections.intro')}</Text>
          <SearchField
            placeholder={t('connections.search')}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          {catalog.isPending ? <Spinner /> : null}
          {catalog.isError ? <Alert tone="danger">{t('connections.loadError')}</Alert> : null}
          {items.length > 0 ? (
            <Section title={t('connections.your')}>
              {visible.length > 0 ? (
                visible.map((item) => {
                  const copy = catalogCopy[item.kind];
                  const connected = item.connection?.status === 'active';
                  const invalid = item.connection?.status === 'invalid_credentials';
                  return (
                    <ConnectionRow
                      key={item.kind}
                      kind={item.kind}
                      title={t(copy.title)}
                      meta={`${t('connections.kind.connector')} · ${t(copy.vendor)}`}
                      description={
                        item.connection?.siteName
                          ? `${t(copy.summary)} ${item.connection.siteName}`
                          : t(copy.summary)
                      }
                      status={
                        connected ? (
                          <Badge tone="success">{t('connections.connected')}</Badge>
                        ) : invalid ? (
                          <Badge tone="danger">{t('connections.needsReconnect')}</Badge>
                        ) : null
                      }
                      onClick={() => navigate(`/connections/${item.kind}`)}
                    />
                  );
                })
              ) : (
                <EmptyState
                  icon="search"
                  title={t('connections.emptySearch')}
                  description={t('connections.emptySearchHint')}
                />
              )}
            </Section>
          ) : null}
        </Page>
      </AppContent>
    </>
  );
}
