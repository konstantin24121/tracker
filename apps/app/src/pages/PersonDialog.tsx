import { useTranslation } from 'react-i18next';
import type { Person, SourceKind, SourceUser } from '@tacker/shared';
import {
  AccountAvatar,
  Avatar,
  DialogHeader,
  Fact,
  FactList,
  Modal,
  SourceIcon,
  Text,
} from '../ui';
import styles from './PersonDialog.module.css';

const sourceNameKey: Record<SourceKind, 'source.jira' | 'source.gitlab' | 'source.slack'> = {
  jira: 'source.jira',
  gitlab: 'source.gitlab',
  slack: 'source.slack',
};

function identityKey(identity: SourceUser): string {
  return `${identity.kind}:${identity.connectionId}:${identity.externalId}`;
}

function AccountFacts({ identity }: { identity: SourceUser }) {
  const { t } = useTranslation();
  const profileLabel = t('people.openProfile', { source: t(sourceNameKey[identity.kind]) });
  const heading = (
    <>
      <SourceIcon kind={identity.kind} />
      <div className={styles.accountTitle}>
        <Text weight="medium">{identity.displayName}</Text>
        <Text size="sm" tone="muted">
          {t(sourceNameKey[identity.kind])}
        </Text>
      </div>
    </>
  );

  return (
    <section className={styles.account}>
      {identity.profileUrl ? (
        <a
          className={styles.accountHead}
          href={identity.profileUrl}
          target="_blank"
          rel="noreferrer"
          aria-label={profileLabel}
        >
          {heading}
        </a>
      ) : (
        <div className={styles.accountHead}>{heading}</div>
      )}
      <FactList>
        {identity.email ? <Fact label={t('people.fact.email')}>{identity.email}</Fact> : null}
        {identity.username ? (
          <Fact label={t('people.fact.username')}>
            {identity.profileUrl ? (
              <a
                className={styles.profileLink}
                href={identity.profileUrl}
                target="_blank"
                rel="noreferrer"
                aria-label={profileLabel}
              >
                @{identity.username}
              </a>
            ) : (
              `@${identity.username}`
            )}
          </Fact>
        ) : null}
        {identity.timeZone ? (
          <Fact label={t('people.fact.timezone')}>{identity.timeZone}</Fact>
        ) : null}
        {identity.locale ? <Fact label={t('people.fact.locale')}>{identity.locale}</Fact> : null}
        {identity.active !== null ? (
          <Fact label={t('people.fact.active')}>
            {identity.active ? t('people.fact.yes') : t('people.fact.no')}
          </Fact>
        ) : null}
        {identity.accountType ? (
          <Fact label={t('people.fact.accountType')}>{identity.accountType}</Fact>
        ) : null}
        {identity.groups.length > 0 ? (
          <Fact label={t('people.fact.groups')}>{identity.groups.join(', ')}</Fact>
        ) : null}
        {identity.applicationRoles.length > 0 ? (
          <Fact label={t('people.fact.roles')}>{identity.applicationRoles.join(', ')}</Fact>
        ) : null}
      </FactList>
    </section>
  );
}

export function PersonDialog({
  person,
  saving,
  error,
  onClose,
  onChoose,
}: {
  person: Person | null;
  saving: boolean;
  error: string | null;
  onClose: () => void;
  onChoose: (avatarUrl: string) => void;
}) {
  const { t } = useTranslation();
  if (!person) return null;

  const options = person.identities.filter((identity) => identity.avatarUrl);

  return (
    <Modal open onClose={onClose} labelledBy="team-person-title" size="compact">
      <DialogHeader
        title={person.displayName}
        titleId="team-person-title"
        closeLabel={t('team.personDialog.close')}
        onClose={onClose}
      />
      <div className={styles.body}>
        <div className={styles.hero}>
          <Avatar name={person.displayName} src={person.avatarUrl} size="xl" />
          <Text tone="muted">
            {person.emails[0] ?? (person.usernames[0] ? `@${person.usernames[0]}` : t('common.none'))}
          </Text>
        </div>
        {options.length > 0 ? (
          <div className={styles.choices}>
            <Text size="sm" tone="muted">
              {t('team.personDialog.avatars')}
            </Text>
            <div className={styles.row}>
              {options.map((identity) => {
                const selected = identity.avatarUrl === person.avatarUrl;
                return (
                  <button
                    key={identityKey(identity)}
                    type="button"
                    className={selected ? `${styles.choice} ${styles.selected}` : styles.choice}
                    disabled={saving}
                    aria-pressed={selected}
                    aria-label={t('team.personDialog.useAvatar', {
                      source: t(sourceNameKey[identity.kind]),
                    })}
                    onClick={() => {
                      if (!identity.avatarUrl || selected) return;
                      onChoose(identity.avatarUrl);
                    }}
                  >
                    <AccountAvatar
                      name={identity.displayName}
                      src={identity.avatarUrl}
                      kind={identity.kind}
                    />
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
        {person.identities.map((identity) => (
          <AccountFacts key={identityKey(identity)} identity={identity} />
        ))}
        {error ? <Text tone="danger">{error}</Text> : null}
      </div>
    </Modal>
  );
}
