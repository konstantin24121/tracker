import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { flowEditPath, flowViewPath } from '../flows/paths';
import { useCreateAndOpenFlow, useFlows } from '../flows/useFlows';
import { useMe } from '../auth/useMe';
import {
  AppContent,
  Button,
  EmptyState,
  Icon,
  List,
  ListItem,
  Page,
  Spinner,
  Stack,
  TopBar,
} from '../ui';

export function HomePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { data: user } = useMe();
  const flows = useFlows();
  const create = useCreateAndOpenFlow();
  const items = flows.data?.items ?? [];

  if (!user) return null;

  const onCreate = () => {
    create.createAndOpen(t('home.newFlow'), (id) => navigate(flowEditPath(id)));
  };

  return (
    <>
      <TopBar
        title={t('home.section.flows')}
        actions={
          <Button
            variant="primary"
            icon={<Icon name="plus" size="sm" />}
            disabled={create.isPending}
            onClick={onCreate}
          >
            {t('home.newFlow')}
          </Button>
        }
      />
      <AppContent>
        <Page>
          {flows.isPending ? <Spinner /> : null}
          {items.length > 0 ? (
            <List>
              {items.map((flow) => (
                <ListItem
                  key={flow.id}
                  title={flow.title}
                  onClick={() => navigate(flowViewPath(flow.id))}
                />
              ))}
            </List>
          ) : !flows.isPending ? (
            <Stack grow align="center">
              <EmptyState
                icon="board"
                title={t('home.flowsGreeting', { name: user.name })}
                description={t('home.flowsEmptyDescription')}
                action={
                  <Button variant="primary" disabled={create.isPending} onClick={onCreate}>
                    {t('home.newFlow')}
                  </Button>
                }
              />
            </Stack>
          ) : null}
        </Page>
      </AppContent>
    </>
  );
}
