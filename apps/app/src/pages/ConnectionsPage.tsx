import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { useConnectionsCatalog } from '../connections/useConnections';
import {
  Alert,
  AppContent,
  Badge,
  ConnectionRow,
  EmptyState,
  Page,
  SearchField,
  Spinner,
  Text,
  TopBar,
} from '../ui';
import styles from './ConnectionsPage.module.css';

export function ConnectionsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const catalog = useConnectionsCatalog();
  const [query, setQuery] = useState('');
  const jira = catalog.data?.items.find((item) => item.kind === 'jira');
  const connected = jira?.connection?.status === 'active';
  const invalid = jira?.connection?.status === 'invalid_credentials';

  const visible = useMemo(() => {
    if (!jira) return false;
    const needle = query.trim().toLowerCase();
    if (!needle) return true;
    return [t('source.jira'), t('connections.vendor.jira'), t('connections.jiraSummary')]
      .join(' ')
      .toLowerCase()
      .includes(needle);
  }, [jira, query, t]);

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
          {jira ? (
            <section className={styles.section}>
              <Text size="sm" tone="muted" weight="medium">
                {t('connections.your')}
              </Text>
              {visible ? (
                <ConnectionRow
                  kind="jira"
                  title={t('source.jira')}
                  meta={`${t('connections.kind.connector')} · ${t('connections.vendor.jira')}`}
                  description={
                    jira.connection?.siteName
                      ? `${t('connections.jiraSummary')} ${jira.connection.siteName}`
                      : t('connections.jiraSummary')
                  }
                  status={
                    connected ? (
                      <Badge tone="success">{t('connections.connected')}</Badge>
                    ) : invalid ? (
                      <Badge tone="danger">{t('connections.needsReconnect')}</Badge>
                    ) : null
                  }
                  onClick={() => navigate('/connections/jira')}
                />
              ) : (
                <EmptyState
                  icon="search"
                  title={t('connections.emptySearch')}
                  description={t('connections.emptySearchHint')}
                />
              )}
            </section>
          ) : null}
        </Page>
      </AppContent>
    </>
  );
}
