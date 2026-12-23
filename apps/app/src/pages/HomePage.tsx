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
  Composer,
  EmptyState,
  Icon,
  IconButton,
  List,
  ListItem,
  Menu,
  MenuItem,
  MenuLabel,
  MenuSeparator,
  Message,
  MessageThread,
  NavItem,
  Panel,
  SearchField,
  Sidebar,
  SidebarSection,
  Stack,
  StatusDot,
  Text,
  TopBar,
  UserChip,
} from '../ui';
import { SettingsDialog, type SettingsSection } from './SettingsDialog';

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

/** Боковая панель подключений пока скрыта; `Panel` и слот `AppShell.panel` сохранены. */
const connectionsPanelEnabled = false;

export function HomePage() {
  const { t } = useTranslation();
  const { data: user } = useMe();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [section, setSection] = useState<Section>('flows');
  const [panelOpen, setPanelOpen] = useState(connectionsPanelEnabled);
  const [drafts, setDrafts] = useState<string[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState<SettingsSection>('account');

  const openSettings = (section: SettingsSection) => {
    setSettingsSection(section);
    setSettingsOpen(true);
  };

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
              <MenuLabel>{user.email}</MenuLabel>
              <MenuItem
                icon={<Icon name="settings" size="sm" />}
                onClick={() => openSettings('account')}
              >
                {t('common.settings')}
              </MenuItem>
              <MenuItem
                icon={<Icon name="user" size="sm" />}
                onClick={() => openSettings('account')}
              >
                {t('common.profile')}
              </MenuItem>
              <MenuSeparator />
              <MenuItem icon={<Icon name="logout" size="sm" />} onClick={onLogout}>
                {t('common.logOut')}
              </MenuItem>
            </Menu>
          }
        >
          <Brand />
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
        </Sidebar>
      }
      panel={
        connectionsPanelEnabled && panelOpen ? (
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
          connectionsPanelEnabled && !panelOpen ? (
            <IconButton label={t('home.showPanel')} onClick={() => setPanelOpen(true)}>
              <Icon name="panel" />
            </IconButton>
          ) : null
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
      <SettingsDialog
        open={settingsOpen}
        user={user}
        initialSection={settingsSection}
        onClose={() => setSettingsOpen(false)}
      />
    </AppShell>
  );
}
