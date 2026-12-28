import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router';
import { SourceKind } from '@tacker/shared';
import { GitLabConnectionDetail } from './GitLabConnectionDetail.js';
import { JiraConnectionDetail } from './JiraConnectionDetail.js';
import { SlackConnectionDetail } from './SlackConnectionDetail.js';
import { Alert, AppContent, Icon, IconButton, Page, TopBar } from '../ui';

export function ConnectionDetailPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { kind: rawKind } = useParams();
  const kind = SourceKind.safeParse(rawKind);

  if (kind.success && kind.data === 'jira') return <JiraConnectionDetail />;
  if (kind.success && kind.data === 'gitlab') return <GitLabConnectionDetail />;
  if (kind.success && kind.data === 'slack') return <SlackConnectionDetail />;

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
