import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import type { User } from '@tacker/shared';
import type { DictionaryKey } from '../locale/dictionary.en.js';
import { useTheme } from '../theme.js';
import {
  Button,
  DialogHeader,
  DialogNavList,
  DialogSplit,
  Modal,
  NavItem,
  SearchField,
  SegmentedControl,
  SettingsGroup,
  SettingsRow,
  Toggle,
} from '../ui';
import type { IconName } from '../ui';

export type SettingsSection =
  'account' | 'appearance' | 'notifications' | 'connections' | 'agents' | 'privacy';

const sections: { id: SettingsSection; icon: IconName; titleKey: DictionaryKey }[] = [
  { id: 'account', icon: 'user', titleKey: 'settings.section.account' },
  { id: 'appearance', icon: 'sliders', titleKey: 'settings.section.appearance' },
  { id: 'notifications', icon: 'bell', titleKey: 'settings.section.notifications' },
  { id: 'connections', icon: 'plug', titleKey: 'settings.section.connections' },
  { id: 'agents', icon: 'spark', titleKey: 'settings.section.agents' },
  { id: 'privacy', icon: 'shield', titleKey: 'settings.section.privacy' },
];

export function SettingsDialog({
  open,
  user,
  initialSection = 'account',
  onClose,
}: {
  open: boolean;
  user: User;
  initialSection?: SettingsSection;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { theme, resolved, setTheme } = useTheme();
  const [section, setSection] = useState<SettingsSection>(initialSection);
  const [query, setQuery] = useState('');
  const [autoMemory, setAutoMemory] = useState(true);
  const [compactSidebar, setCompactSidebar] = useState(false);
  const [emailDigest, setEmailDigest] = useState(true);
  const [desktopAlerts, setDesktopAlerts] = useState(false);
  const [shareUsage, setShareUsage] = useState(false);

  useEffect(() => {
    if (!open) return;
    setSection(initialSection);
    setQuery('');
  }, [open, initialSection]);

  const visibleSections = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return sections;
    return sections.filter((item) => t(item.titleKey).toLowerCase().includes(needle));
  }, [query, t]);

  return (
    <Modal open={open} onClose={onClose} labelledBy="settings-title">
      <DialogHeader
        title={t('settings.title')}
        titleId="settings-title"
        closeLabel={t('settings.close')}
        onClose={onClose}
      />
      <DialogSplit
        nav={
          <>
            <SearchField
              placeholder={t('common.search')}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <DialogNavList>
              {visibleSections.map((item) => (
                <NavItem
                  key={item.id}
                  icon={item.icon}
                  active={section === item.id}
                  onClick={() => setSection(item.id)}
                >
                  {t(item.titleKey)}
                </NavItem>
              ))}
            </DialogNavList>
          </>
        }
      >
        {section === 'account' ? (
          <SettingsGroup title={t('settings.section.account')}>
            <SettingsRow title={t('settings.account.name')} description={user.name} />
            <SettingsRow title={t('settings.account.email')} description={user.email} />
            <SettingsRow
              title={t('settings.account.instructions')}
              badge={t('settings.localOnly')}
              description={t('settings.account.instructionsHint')}
              action={<Button size="sm">{t('settings.edit')}</Button>}
            />
            <SettingsRow
              title={t('settings.account.autoMemory')}
              badge={t('settings.localOnly')}
              description={t('settings.account.autoMemoryHint')}
              action={
                <Toggle
                  checked={autoMemory}
                  onChange={setAutoMemory}
                  label={t('settings.account.autoMemory')}
                  hideLabel
                />
              }
            />
          </SettingsGroup>
        ) : null}
        {section === 'appearance' ? (
          <SettingsGroup title={t('settings.section.appearance')}>
            <SettingsRow
              title={t('settings.appearance.theme')}
              description={
                theme === 'auto'
                  ? resolved === 'light'
                    ? t('settings.appearance.themeHintAutoLight')
                    : t('settings.appearance.themeHintAutoDark')
                  : theme === 'light'
                    ? t('settings.appearance.themeHintLight')
                    : t('settings.appearance.themeHintDark')
              }
              action={
                <SegmentedControl
                  value={theme}
                  onChange={(id) => {
                    if (id === 'auto' || id === 'light' || id === 'dark') setTheme(id);
                  }}
                  items={[
                    { id: 'auto', label: t('settings.appearance.themeAuto') },
                    { id: 'light', label: t('settings.appearance.themeLight') },
                    { id: 'dark', label: t('settings.appearance.themeDark') },
                  ]}
                />
              }
            />
            <SettingsRow
              title={t('settings.appearance.compactSidebar')}
              description={t('settings.appearance.compactSidebarHint')}
              action={
                <Toggle
                  checked={compactSidebar}
                  onChange={setCompactSidebar}
                  label={t('settings.appearance.compactSidebar')}
                  hideLabel
                />
              }
            />
          </SettingsGroup>
        ) : null}
        {section === 'notifications' ? (
          <SettingsGroup title={t('settings.section.notifications')}>
            <SettingsRow
              title={t('settings.notifications.emailDigest')}
              description={t('settings.notifications.emailDigestHint')}
              action={
                <Toggle
                  checked={emailDigest}
                  onChange={setEmailDigest}
                  label={t('settings.notifications.emailDigest')}
                  hideLabel
                />
              }
            />
            <SettingsRow
              title={t('settings.notifications.desktopAlerts')}
              description={t('settings.notifications.desktopAlertsHint')}
              action={
                <Toggle
                  checked={desktopAlerts}
                  onChange={setDesktopAlerts}
                  label={t('settings.notifications.desktopAlerts')}
                  hideLabel
                />
              }
            />
          </SettingsGroup>
        ) : null}
        {section === 'connections' ? (
          <SettingsGroup title={t('settings.section.connections')}>
            <SettingsRow
              title={t('source.jira')}
              description={t('connections.jiraDescription')}
              action={
                <Button
                  size="sm"
                  onClick={() => {
                    onClose();
                    navigate('/connections/jira');
                  }}
                >
                  {t('settings.connections.connect')}
                </Button>
              }
            />
            <SettingsRow
              title={t('source.gitlab')}
              description={t('connections.gitlabDescription')}
              action={
                <Button
                  size="sm"
                  onClick={() => {
                    onClose();
                    navigate('/connections/gitlab');
                  }}
                >
                  {t('settings.connections.connect')}
                </Button>
              }
            />
            <SettingsRow
              title={t('source.slack')}
              description={t('connections.slackDescription')}
              action={
                <Button
                  size="sm"
                  onClick={() => {
                    onClose();
                    navigate('/connections/slack');
                  }}
                >
                  {t('settings.connections.connect')}
                </Button>
              }
            />
          </SettingsGroup>
        ) : null}
        {section === 'agents' ? (
          <SettingsGroup title={t('settings.section.agents')}>
            <SettingsRow
              title={t('agent.claude')}
              description={t('agents.claudeSummary')}
              action={
                <Button
                  size="sm"
                  onClick={() => {
                    onClose();
                    navigate('/agents/claude');
                  }}
                >
                  {t('settings.connections.connect')}
                </Button>
              }
            />
            <SettingsRow
              title={t('agent.cursor')}
              description={t('agents.cursorSummary')}
              action={
                <Button
                  size="sm"
                  onClick={() => {
                    onClose();
                    navigate('/agents/cursor');
                  }}
                >
                  {t('settings.connections.connect')}
                </Button>
              }
            />
            <SettingsRow
              title={t('agent.openai')}
              description={t('agents.openaiSummary')}
              action={
                <Button
                  size="sm"
                  onClick={() => {
                    onClose();
                    navigate('/agents/openai');
                  }}
                >
                  {t('settings.connections.connect')}
                </Button>
              }
            />
          </SettingsGroup>
        ) : null}
        {section === 'privacy' ? (
          <SettingsGroup title={t('settings.section.privacy')}>
            <SettingsRow
              title={t('settings.privacy.shareUsage')}
              description={t('settings.privacy.shareUsageHint')}
              action={
                <Toggle
                  checked={shareUsage}
                  onChange={setShareUsage}
                  label={t('settings.privacy.shareUsage')}
                  hideLabel
                />
              }
            />
            <SettingsRow
              title={t('settings.privacy.credentials')}
              description={t('settings.privacy.credentialsHint')}
            />
          </SettingsGroup>
        ) : null}
      </DialogSplit>
    </Modal>
  );
}
