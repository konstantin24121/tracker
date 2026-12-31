import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Outlet, useLocation, useNavigate } from 'react-router';
import { logout } from '../api/client';
import { meQueryKey, useMe } from '../auth/useMe';
import {
  AppShell,
  Icon,
  IconButton,
  Menu,
  MenuItem,
  MenuLabel,
  MenuSeparator,
  NavItem,
  SearchField,
  Sidebar,
  SidebarSection,
  UserChip,
} from '../ui';
import { flowEditPath } from '../flows/paths';
import { useCreateAndOpenFlow } from '../flows/useFlows';
import { SettingsDialog, type SettingsSection } from '../pages/SettingsDialog';
import { FlowsNav } from './FlowsNav';

export function AppLayout() {
  const { t } = useTranslation();
  const { data: user } = useMe();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState<SettingsSection>('account');
  const createFlow = useCreateAndOpenFlow();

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

  const section = location.pathname.startsWith('/connections')
    ? 'connections'
    : location.pathname.startsWith('/agents')
      ? 'agents'
      : location.pathname.startsWith('/team')
        ? 'team'
        : location.pathname.startsWith('/dev')
          ? 'dev'
          : 'flows';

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
          <SearchField placeholder={t('common.search')} />
          <SidebarSection>
            <NavItem
              icon="spark"
              active={location.pathname === '/'}
              onClick={() => navigate('/')}
              action={
                <IconButton
                  label={t('home.newFlow')}
                  size="sm"
                  disabled={createFlow.isPending}
                  onClick={(event) => {
                    event.stopPropagation();
                    createFlow.createAndOpen(t('home.newFlow'), (id) => navigate(flowEditPath(id)));
                  }}
                >
                  <Icon name="plus" size="sm" />
                </IconButton>
              }
            >
              {t('home.section.flows')}
            </NavItem>
            <FlowsNav />
            <NavItem icon="user" active={section === 'team'} onClick={() => navigate('/team')}>
              {t('home.section.team')}
            </NavItem>
            <NavItem
              icon="plug"
              active={section === 'connections'}
              onClick={() => navigate('/connections')}
            >
              {t('home.section.connections')}
            </NavItem>
            <NavItem icon="spark" active={section === 'agents'} onClick={() => navigate('/agents')}>
              {t('home.section.agents')}
            </NavItem>
            <NavItem icon="layout" active={section === 'dev'} onClick={() => navigate('/dev')}>
              {t('home.section.dev')}
            </NavItem>
          </SidebarSection>
        </Sidebar>
      }
    >
      <Outlet />
      <SettingsDialog
        open={settingsOpen}
        user={user}
        initialSection={settingsSection}
        onClose={() => setSettingsOpen(false)}
      />
    </AppShell>
  );
}
