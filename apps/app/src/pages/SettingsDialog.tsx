import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { User } from '@tacker/shared';
import type { DictionaryKey } from '../locale/dictionary.en.js';
import {
  Badge,
  Button,
  Heading,
  Icon,
  IconButton,
  Modal,
  NavItem,
  SearchField,
  Text,
  Toggle,
} from '../ui';
import type { IconName } from '../ui';
import styles from './SettingsDialog.module.css';

export type SettingsSection =
  'account' | 'appearance' | 'notifications' | 'connections' | 'privacy';

const sections: { id: SettingsSection; icon: IconName; titleKey: DictionaryKey }[] = [
  { id: 'account', icon: 'user', titleKey: 'settings.section.account' },
  { id: 'appearance', icon: 'sliders', titleKey: 'settings.section.appearance' },
  { id: 'notifications', icon: 'bell', titleKey: 'settings.section.notifications' },
  { id: 'connections', icon: 'plug', titleKey: 'settings.section.connections' },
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
      <div className={styles.header}>
        <Heading as="h2" size="sm" id="settings-title">
          {t('settings.title')}
        </Heading>
        <IconButton label={t('settings.close')} size="sm" onClick={onClose}>
          <Icon name="close" size="sm" />
        </IconButton>
      </div>
      <div className={styles.body}>
        <nav className={styles.nav}>
          <SearchField
            placeholder={t('common.search')}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <div className={styles.navList}>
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
          </div>
        </nav>
        <div className={styles.content}>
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
                description={t('settings.appearance.themeHint')}
                action={<Button size="sm">{t('settings.appearance.themeDark')}</Button>}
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
                description={t('home.sourceNotConnected')}
                action={<Button size="sm">{t('settings.connections.connect')}</Button>}
              />
              <SettingsRow
                title={t('source.gitlab')}
                description={t('home.sourceNotConnected')}
                action={<Button size="sm">{t('settings.connections.connect')}</Button>}
              />
              <SettingsRow
                title={t('source.slack')}
                description={t('home.sourceNotConnected')}
                action={<Button size="sm">{t('settings.connections.connect')}</Button>}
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
        </div>
      </div>
    </Modal>
  );
}

function SettingsGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={styles.group}>
      <Heading as="h3" size="sm">
        {title}
      </Heading>
      <div className={styles.rows}>{children}</div>
    </section>
  );
}

function SettingsRow({
  title,
  description,
  badge,
  action,
}: {
  title: string;
  description?: string;
  badge?: string;
  action?: ReactNode;
}) {
  return (
    <div className={styles.row}>
      <div className={styles.copy}>
        <div className={styles.titleLine}>
          <Text as="span" weight="medium">
            {title}
          </Text>
          {badge ? <Badge>{badge}</Badge> : null}
        </div>
        {description ? (
          <Text size="sm" tone="muted">
            {description}
          </Text>
        ) : null}
      </div>
      {action ? <div className={styles.action}>{action}</div> : null}
    </div>
  );
}
