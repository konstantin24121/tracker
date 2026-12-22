import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { logout } from '../api/client';
import { meQueryKey, useMe } from '../auth/useMe';
import type { DictionaryKey } from '../locale/dictionary.en.js';
import {
  AppContent,
  AppShell,
  Badge,
  Brand,
  Button,
  Composer,
  EmptyState,
  Icon,
  IconButton,
  List,
  ListItem,
  Menu,
  MenuItem,
  Message,
  MessageThread,
  NavItem,
  Panel,
  SearchField,
  Sidebar,
  SidebarHint,
  SidebarSection,
  Stack,
  StatusDot,
  Text,
  TopBar,
  UserChip,
} from '../ui';

type Section = 'flows' | 'tasks' | 'connections';

const sectionTitleKey: Record<Section, DictionaryKey> = {
  flows: 'home.section.flows',
  tasks: 'home.section.tasks',
  connections: 'home.section.connections',
};

const sourceKeys = [
  { id: 'jira', titleKey: 'source.jira' },
  { id: 'gitlab', titleKey: 'source.gitlab' },
  { id: 'slack', titleKey: 'source.slack' },
] as const;

export function HomePage() {
  const { t } = useTranslation();
  const { data: user } = useMe();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [section, setSection] = useState<Section>('flows');
  const [panelOpen, setPanelOpen] = useState(true);
  const [drafts, setDrafts] = useState<string[]>([]);

  const onLogout = async () => {
    await logout();
    queryClient.setQueryData(meQueryKey, null);
    navigate('/login', { replace: true });
  };

  if (!user) return null;

  return (
    <AppShell
      sidebar={
        <Sidebar
          footer={
            <Menu
              placement="up"
              trigger={<UserChip name={user.name} email={user.email} avatarUrl={user.avatarUrl} />}
            >
              <MenuItem icon={<Icon name="logout" size="sm" />} onClick={onLogout}>
                {t('common.signOut')}
              </MenuItem>
            </Menu>
          }
        >
          <Brand />
          <Button
            variant="secondary"
            fullWidth
            icon={<Icon name="plus" size="sm" />}
            onClick={() => setSection('flows')}
          >
            {t('home.newFlow')}
          </Button>
          <SearchField placeholder={t('common.search')} />
          <SidebarSection>
            <NavItem icon="spark" active={section === 'flows'} onClick={() => setSection('flows')}>
              {t('home.section.flows')}
            </NavItem>
            <NavItem icon="board" active={section === 'tasks'} onClick={() => setSection('tasks')}>
              {t('home.section.tasks')}
            </NavItem>
            <NavItem
              icon="plug"
              active={section === 'connections'}
              onClick={() => setSection('connections')}
            >
              {t('home.section.connections')}
            </NavItem>
          </SidebarSection>
          <SidebarSection title={t('home.recent')}>
            <SidebarHint>
              <Text tone="faint" size="sm">
                {t('home.noFlowsYet')}
              </Text>
            </SidebarHint>
          </SidebarSection>
        </Sidebar>
      }
      panel={
        panelOpen ? (
          <Panel
            title={t('home.section.connections')}
            actions={
              <IconButton label={t('home.hidePanel')} size="sm" onClick={() => setPanelOpen(false)}>
                <Icon name="close" size="sm" />
              </IconButton>
            }
          >
            <List>
              {sourceKeys.map((source) => (
                <ListItem
                  key={source.id}
                  leading={<StatusDot />}
                  title={t(source.titleKey)}
                  subtitle={t('home.sourceNotConnected')}
                  trailing={<Badge>{t('common.none')}</Badge>}
                />
              ))}
            </List>
            <Text tone="muted" size="sm">
              {t('home.connectionsHint')}
            </Text>
          </Panel>
        ) : null
      }
    >
      <TopBar
        title={t(sectionTitleKey[section])}
        actions={
          panelOpen ? null : (
            <IconButton label={t('home.showPanel')} onClick={() => setPanelOpen(true)}>
              <Icon name="panel" />
            </IconButton>
          )
        }
      />
      <AppContent>
        {section === 'flows' && drafts.length > 0 ? (
          <MessageThread>
            {drafts.map((draft, index) => (
              <Message key={`${draft}-${index}`} role="user">
                {draft}
              </Message>
            ))}
            <Message role="assistant">{t('home.agentPlaceholder')}</Message>
          </MessageThread>
        ) : (
          <Stack grow align="center">
            {section === 'flows' ? (
              <EmptyState
                icon="spark"
                title={t('home.flowsGreeting', { name: user.name })}
                description={t('home.flowsEmptyDescription')}
              />
            ) : null}
            {section === 'tasks' ? (
              <EmptyState
                icon="board"
                title={t('home.tasksEmptyTitle')}
                description={t('home.tasksEmptyDescription')}
              />
            ) : null}
            {section === 'connections' ? (
              <EmptyState
                icon="plug"
                title={t('home.connectionsEmptyTitle')}
                description={t('home.connectionsEmptyDescription')}
              />
            ) : null}
          </Stack>
        )}
      </AppContent>
      <Composer
        placeholder={t('home.composerPlaceholder')}
        hint={t('home.composerHint')}
        onSubmit={(value) => setDrafts((current) => [...current, value])}
      />
    </AppShell>
  );
}
