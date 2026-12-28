import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Person, SourceUser } from '@tacker/shared';
import { identityAccountLabel, unmatchedServicePeople } from '../people/matchProfiles.js';
import {
  AccountAvatar,
  Avatar,
  Button,
  DialogHeader,
  List,
  ListItem,
  Modal,
  SearchField,
  Text,
} from '../ui';
import styles from './MatchPeopleDialog.module.css';

function matchesNeedle(person: Person, needle: string): boolean {
  if (!needle) return true;
  const haystack = [
    person.displayName,
    ...person.emails,
    ...person.usernames,
    ...person.identities.flatMap((identity) => [
      identity.displayName,
      identity.username ?? '',
      identity.email ?? '',
    ]),
  ]
    .join(' ')
    .toLowerCase();
  return haystack.includes(needle);
}

function sourceSubtitle(person: Person): string {
  return person.identities
    .map((identity: SourceUser) => identityAccountLabel(identity))
    .join(' · ');
}

function PickerColumn({
  title,
  people,
  selectedId,
  onSelect,
  showSource,
}: {
  title: string;
  people: Person[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  showSource?: boolean;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return people.filter((person) => matchesNeedle(person, needle));
  }, [people, query]);

  return (
    <div className={styles.column}>
      <Text weight="medium">{title}</Text>
      <SearchField
        className={styles.search}
        placeholder={t('team.search')}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <div className={styles.results}>
        {visible.length > 0 ? (
          <List>
            {visible.map((person) => {
              const identity = person.identities[0];
              return (
                <ListItem
                  key={person.id}
                  leading={
                    showSource && identity ? (
                      <AccountAvatar
                        name={person.displayName}
                        src={person.avatarUrl}
                        kind={identity.kind}
                      />
                    ) : (
                      <Avatar name={person.displayName} src={person.avatarUrl} />
                    )
                  }
                  title={<span className={styles.label}>{person.displayName}</span>}
                  subtitle={
                    <span className={styles.label}>
                      {person.emails[0] ?? sourceSubtitle(person)}
                    </span>
                  }
                  selected={selectedId === person.id}
                  onClick={() => onSelect(person.id)}
                />
              );
            })}
          </List>
        ) : (
          <Text tone="muted">{t('team.matchDialog.empty')}</Text>
        )}
      </div>
    </div>
  );
}

export function MatchPeopleDialog({
  open,
  people,
  saving,
  error,
  onClose,
  onMatch,
}: {
  open: boolean;
  people: Person[];
  saving: boolean;
  error: string | null;
  onClose: () => void;
  onMatch: (profile: Person, account: Person) => void;
}) {
  const { t } = useTranslation();
  const [profileId, setProfileId] = useState<string | null>(null);
  const [accountId, setAccountId] = useState<string | null>(null);
  const profile = people.find((person) => person.id === profileId) ?? null;
  const accounts = unmatchedServicePeople(people, profile);
  const account = accounts.find((person) => person.id === accountId) ?? null;

  useEffect(() => {
    if (open) return;
    setProfileId(null);
    setAccountId(null);
  }, [open]);

  useEffect(() => {
    setAccountId(null);
  }, [profileId]);

  return (
    <Modal open={open} onClose={onClose} labelledBy="team-match-title">
      <DialogHeader
        title={t('team.matchDialog.title')}
        titleId="team-match-title"
        closeLabel={t('team.matchDialog.close')}
        onClose={onClose}
      />
      <div className={styles.body}>
        <Text tone="muted">{t('team.matchDialog.hint')}</Text>
        <div className={styles.columns}>
          <PickerColumn
            title={t('team.matchDialog.profile')}
            people={people}
            selectedId={profileId}
            onSelect={setProfileId}
          />
          <PickerColumn
            title={t('team.matchDialog.accounts')}
            people={accounts}
            selectedId={accountId}
            onSelect={setAccountId}
            showSource
          />
        </div>
        {error ? <Text tone="danger">{error}</Text> : null}
        <div className={styles.footer}>
          <Button onClick={onClose}>{t('team.matchDialog.cancel')}</Button>
          <Button
            variant="primary"
            disabled={!profile || !account || saving}
            onClick={() => {
              if (!profile || !account) return;
              onMatch(profile, account);
            }}
          >
            {saving ? t('team.matchDialog.saving') : t('team.matchDialog.save')}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
