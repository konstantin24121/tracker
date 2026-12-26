import type { Person, SourceKind } from '@tacker/shared';
import { useTranslation } from 'react-i18next';
import { Avatar } from './Avatar';
import { Fact, FactList } from './FactList';
import { Identity } from './Identity';
import { SourceIcon } from './SourceIcon';
import { Stack } from './Stack';
import styles from './PersonCard.module.css';

const sourceNameKey: Record<SourceKind, 'source.jira' | 'source.gitlab' | 'source.slack'> = {
  jira: 'source.jira',
  gitlab: 'source.gitlab',
  slack: 'source.slack',
};

export function PersonCard({ person }: { person: Person }) {
  const { t } = useTranslation();
  const timeZones = [
    ...new Set(person.identities.map((identity) => identity.timeZone).filter(Boolean)),
  ];
  const groups = [...new Set(person.identities.flatMap((identity) => identity.groups))];
  const roles = [...new Set(person.identities.flatMap((identity) => identity.applicationRoles))];
  const locales = [
    ...new Set(person.identities.map((identity) => identity.locale).filter(Boolean)),
  ];

  return (
    <Stack gap={6}>
      <Identity
        leading={<Avatar name={person.displayName} src={person.avatarUrl} size="lg" />}
        title={person.displayName}
        subtitle={person.emails[0] ?? (person.usernames[0] ? `@${person.usernames[0]}` : undefined)}
      />

      <div className={styles.sources}>
        {person.identities.map((identity) => {
          const label = t('people.openProfile', { source: t(sourceNameKey[identity.kind]) });
          const content = <SourceIcon kind={identity.kind} />;
          if (!identity.profileUrl) {
            return (
              <span
                key={`${identity.kind}:${identity.connectionId}:${identity.externalId}`}
                title={label}
              >
                {content}
              </span>
            );
          }
          return (
            <a
              key={`${identity.kind}:${identity.connectionId}:${identity.externalId}`}
              className={styles.sourceLink}
              href={identity.profileUrl}
              target="_blank"
              rel="noreferrer"
              aria-label={label}
              title={label}
            >
              {content}
            </a>
          );
        })}
      </div>

      <FactList>
        {person.emails.length > 0 ? (
          <Fact label={t('people.fact.email')}>{person.emails.join(', ')}</Fact>
        ) : null}
        {person.usernames.length > 0 ? (
          <Fact label={t('people.fact.username')}>
            {person.usernames.map((name) => `@${name}`).join(', ')}
          </Fact>
        ) : null}
        {timeZones.length > 0 ? (
          <Fact label={t('people.fact.timezone')}>{timeZones.join(', ')}</Fact>
        ) : null}
        {locales.length > 0 ? (
          <Fact label={t('people.fact.locale')}>{locales.join(', ')}</Fact>
        ) : null}
        {groups.length > 0 ? (
          <Fact label={t('people.fact.groups')}>{groups.join(', ')}</Fact>
        ) : null}
        {roles.length > 0 ? <Fact label={t('people.fact.roles')}>{roles.join(', ')}</Fact> : null}
        <Fact label={t('people.fact.sources')}>
          {person.identities
            .map((identity) => t(sourceNameKey[identity.kind]))
            .filter((value, index, list) => list.indexOf(value) === index)
            .join(', ')}
        </Fact>
      </FactList>
    </Stack>
  );
}
