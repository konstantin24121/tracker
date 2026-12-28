import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import type { Person, SourceKind, UserMatchProfile } from '@tacker/shared';
import { isServiceAccount, personHasManualMatch, profileForPerson } from '../people/matchPeople.js';
import { mergeProfiles, profileFromPeople } from '../people/matchProfiles.js';
import { useSaveUserMatches, useUserMatches } from '../people/useUserMatches.js';
import { ApiError } from '../api/client';
import {
  useConnectionKind,
  usePeopleDirectory,
  useSyncPeopleDirectory,
} from '../connections/useConnections';
import { NeedsApprovalAlert } from '../connections/NeedsApprovalAlert.js';
import { MatchPeopleDialog } from './MatchPeopleDialog.js';
import { PersonDialog } from './PersonDialog.js';
import {
  Alert,
  AppContent,
  Avatar,
  Badge,
  Button,
  EmptyState,
  Icon,
  Page,
  SearchField,
  Select,
  SourceIcon,
  Spinner,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
  Text,
  TopBar,
} from '../ui';
import styles from './TeamPage.module.css';

const SOURCE_ORDER: SourceKind[] = ['jira', 'gitlab', 'slack'];
const sourceNameKey: Record<SourceKind, 'source.jira' | 'source.gitlab' | 'source.slack'> = {
  jira: 'source.jira',
  gitlab: 'source.gitlab',
  slack: 'source.slack',
};

type TeamTab = 'all' | 'matched' | 'unmatched';
type ServiceFilter = 'all' | SourceKind;
type SortColumn = 'person' | 'email' | 'services' | 'match';
type SortDirection = 'asc' | 'desc';

interface TeamSort {
  column: SortColumn;
  direction: SortDirection;
}

const TEAM_SORT_KEY = 'tacker.team.tableSort';
const SORT_COLUMNS: SortColumn[] = ['person', 'email', 'services', 'match'];

function isMatched(person: Person): boolean {
  return new Set(person.identities.map((identity) => identity.kind)).size >= 2;
}

function isHuman(person: Person): boolean {
  return !person.identities.every((identity) => isServiceAccount(identity));
}

function personHaystack(person: Person): string {
  return [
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
}

function readTeamSort(): TeamSort | null {
  try {
    const raw = sessionStorage.getItem(TEAM_SORT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<TeamSort>;
    if (!SORT_COLUMNS.includes(parsed.column as SortColumn)) return null;
    if (parsed.direction !== 'asc' && parsed.direction !== 'desc') return null;
    return { column: parsed.column as SortColumn, direction: parsed.direction };
  } catch {
    return null;
  }
}

function writeTeamSort(sort: TeamSort) {
  sessionStorage.setItem(TEAM_SORT_KEY, JSON.stringify(sort));
}

function servicesKey(person: Person): string {
  return [...new Set(person.identities.map((identity) => identity.kind))].sort().join(',');
}

function matchValue(
  person: Person,
  users: Parameters<typeof personHasManualMatch>[1],
  manual: UserMatchProfile[],
): number {
  if (personHasManualMatch(person, users, manual)) return 0;
  if (isMatched(person)) return 1;
  return 2;
}

function comparePeople(
  left: Person,
  right: Person,
  sort: TeamSort | null,
  users: Parameters<typeof personHasManualMatch>[1],
  manual: UserMatchProfile[],
): number {
  const direction = sort?.direction === 'desc' ? -1 : 1;
  if (!sort) {
    const rank = matchRank(left, users, manual) - matchRank(right, users, manual);
    if (rank !== 0) return rank;
    return left.displayName.localeCompare(right.displayName);
  }
  if (sort.column === 'person') {
    return direction * left.displayName.localeCompare(right.displayName);
  }
  if (sort.column === 'email') {
    const leftEmail = left.emails[0] ?? '';
    const rightEmail = right.emails[0] ?? '';
    if (!leftEmail && rightEmail) return 1;
    if (leftEmail && !rightEmail) return -1;
    return direction * leftEmail.localeCompare(rightEmail);
  }
  if (sort.column === 'services') {
    return direction * servicesKey(left).localeCompare(servicesKey(right));
  }
  const match = matchValue(left, users, manual) - matchValue(right, users, manual);
  if (match !== 0) return direction * match;
  return left.displayName.localeCompare(right.displayName);
}

function SortHeader({
  column,
  label,
  sort,
  onSort,
}: {
  column: SortColumn;
  label: string;
  sort: TeamSort | null;
  onSort: (column: SortColumn) => void;
}) {
  const active = sort?.column === column;
  const ariaSort = !active ? 'none' : sort.direction === 'asc' ? 'ascending' : 'descending';
  return (
    <TableHeader aria-sort={ariaSort}>
      <button type="button" className={styles.sort} onClick={() => onSort(column)}>
        {label}
        <Icon
          name="chevronDown"
          size="sm"
          className={
            active
              ? sort.direction === 'asc'
                ? `${styles.sortIcon} ${styles.sortAsc}`
                : styles.sortIcon
              : `${styles.sortIcon} ${styles.sortIdle}`
          }
        />
      </button>
    </TableHeader>
  );
}

function matchRank(
  person: Person,
  users: Parameters<typeof personHasManualMatch>[1],
  manual: UserMatchProfile[],
) {
  if (personHasManualMatch(person, users, manual)) return 0;
  if (isMatched(person)) return 1;
  return 2;
}

function ServicesCell({ person }: { person: Person }) {
  const { t } = useTranslation();
  return (
    <div className={styles.services}>
      {person.identities.map((identity) => {
        const icon = <SourceIcon kind={identity.kind} />;
        const key = `${identity.kind}:${identity.connectionId}:${identity.externalId}`;
        if (!identity.profileUrl) {
          return <span key={key}>{icon}</span>;
        }
        return (
          <a
            key={key}
            className={styles.serviceLink}
            href={identity.profileUrl}
            target="_blank"
            rel="noreferrer"
            aria-label={t('people.openProfile', { source: t(sourceNameKey[identity.kind]) })}
          >
            {icon}
          </a>
        );
      })}
    </div>
  );
}

export function TeamPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const jira = useConnectionKind('jira');
  const gitlab = useConnectionKind('gitlab');
  const slack = useConnectionKind('slack');
  const jiraConnection = jira.item?.connection ?? null;
  const gitlabConnection = gitlab.item?.connection ?? null;
  const slackConnection = slack.item?.connection ?? null;
  const jiraConnected = jiraConnection?.status === 'active';
  const gitlabConnected = gitlabConnection?.status === 'active';
  const slackConnected = slackConnection?.status === 'active';
  const people = usePeopleDirectory();
  const userMatches = useUserMatches();
  const saveMatches = useSaveUserMatches();
  const directorySync = useSyncPeopleDirectory({
    jiraConnectionId: jiraConnected ? jiraConnection?.id : undefined,
    gitlabConnectionId: gitlabConnected ? gitlabConnection?.id : undefined,
    slackConnectionId: slackConnected ? slackConnection?.id : undefined,
  });
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<TeamTab>('all');
  const [service, setService] = useState<ServiceFilter>('all');
  const [sort, setSort] = useState<TeamSort | null>(() => readTeamSort());
  const [matchOpen, setMatchOpen] = useState(false);
  const [openPerson, setOpenPerson] = useState<Person | null>(null);
  const autoSyncFor = useRef<string | null>(null);

  const catalogPending = jira.isPending || gitlab.isPending || slack.isPending;
  const anyConnected = jiraConnected || gitlabConnected || slackConnected;
  const connectedCount = [jiraConnected, gitlabConnected, slackConnected].filter(Boolean).length;
  const bothConnected = connectedCount >= 2;
  const syncKey = `${jiraConnected ? jiraConnection?.id : ''}:${gitlabConnected ? gitlabConnection?.id : ''}:${slackConnected ? slackConnection?.id : ''}`;
  const needsApproval =
    directorySync.error instanceof ApiError && directorySync.error.code === 'PERMISSION_REQUIRED';
  const manual = userMatches.data?.matches ?? people.data?.manual ?? [];
  const users = people.data?.users ?? [];

  useEffect(() => {
    if (!anyConnected || catalogPending) return;
    if (autoSyncFor.current === syncKey) return;
    autoSyncFor.current = syncKey;
    directorySync.mutate(false);
  }, [anyConnected, catalogPending, directorySync, syncKey]);

  const humans = (people.data?.people ?? []).filter(isHuman);
  const matched = humans.filter(isMatched);
  const unmatched = humans.filter((person) => !isMatched(person));
  const serviceKinds = SOURCE_ORDER.filter(
    (kind) =>
      (kind === 'jira' && jiraConnected) ||
      (kind === 'gitlab' && gitlabConnected) ||
      (kind === 'slack' && slackConnected) ||
      humans.some((person) => person.identities.some((identity) => identity.kind === kind)),
  );
  const dialogPerson = openPerson
    ? ((people.data?.people ?? []).find((person) =>
        person.identities.some((identity) =>
          openPerson.identities.some(
            (item) =>
              item.kind === identity.kind &&
              item.connectionId === identity.connectionId &&
              item.externalId === identity.externalId,
          ),
        ),
      ) ?? openPerson)
    : null;
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return humans
      .filter((person) => {
        if (tab === 'matched') return isMatched(person);
        if (tab === 'unmatched') return !isMatched(person);
        return true;
      })
      .filter((person) =>
        service === 'all' ? true : person.identities.some((identity) => identity.kind === service),
      )
      .filter((person) => (needle ? personHaystack(person).includes(needle) : true))
      .sort((left, right) => comparePeople(left, right, sort, users, manual));
  }, [humans, manual, query, service, sort, tab, users]);

  const changeSort = (column: SortColumn) => {
    setSort((current) => {
      const next: TeamSort =
        current?.column === column
          ? { column, direction: current.direction === 'asc' ? 'desc' : 'asc' }
          : { column, direction: 'asc' };
      writeTeamSort(next);
      return next;
    });
  };

  const savePair = (profile: Person, account: Person) => {
    const next = profileFromPeople(profile, account, manual);
    saveMatches.mutate(mergeProfiles(manual, next), {
      onSuccess: () => setMatchOpen(false),
    });
  };

  const saveAvatar = (person: Person, avatarUrl: string | null) => {
    const existing = profileForPerson(person, manual);
    if (!avatarUrl && existing && !personHasManualMatch(person, users, manual)) {
      saveMatches.mutate(manual.filter((profile) => profile !== existing));
      return;
    }
    const next: UserMatchProfile = {
      email: person.emails[0] ?? existing?.email ?? null,
      avatarUrl,
      accounts: existing?.accounts ?? profileFromPeople(person, null, manual).accounts,
    };
    saveMatches.mutate(mergeProfiles(manual, next));
  };

  const removeManual = (person: Person) => {
    const existing = profileForPerson(person, manual);
    saveMatches.mutate(
      manual.filter((profile) => {
        if (existing && profile === existing) return false;
        return !Object.entries(profile.accounts).some(([kind, id]) =>
          person.identities.some(
            (identity) => identity.kind === kind && identity.externalId === id,
          ),
        );
      }),
    );
  };

  return (
    <>
      <TopBar title={t('home.section.team')} />
      <AppContent>
        <Page table align="start">
          {catalogPending || (people.isPending && humans.length === 0) ? <Spinner /> : null}
          {jira.isError || gitlab.isError || slack.isError || userMatches.isError ? (
            <Alert tone="danger">{t('connections.loadError')}</Alert>
          ) : null}

          {!catalogPending && !anyConnected ? (
            <EmptyState
              icon="plug"
              title={t('team.connectTitle')}
              description={t('team.connectDescription')}
              action={
                <Button variant="primary" onClick={() => navigate('/connections')}>
                  {t('connections.connect')}
                </Button>
              }
            />
          ) : null}

          {anyConnected ? (
            <Stack gap={7}>
              <div className={styles.header}>
                <Stack gap={2} className={styles.summary}>
                  <Text tone="muted">{t('team.hint')}</Text>
                  <Text size="sm" tone="muted">
                    {directorySync.isPending
                      ? t('team.updating')
                      : t('team.summary', {
                          matched: matched.length,
                          unmatched: unmatched.length,
                        })}
                  </Text>
                </Stack>
                <Badge tone="neutral" className={styles.badge}>
                  {t('team.localBadge')}
                </Badge>
              </div>

              {needsApproval ? (
                <NeedsApprovalAlert
                  message={t('team.needsApproval')}
                  onApprove={() => directorySync.mutate(true)}
                />
              ) : null}
              {directorySync.isError && !needsApproval ? (
                <Alert tone="danger">{t('team.syncFailed')}</Alert>
              ) : null}
              {saveMatches.isError ? (
                <Alert tone="danger">{t('team.matchSaveFailed')}</Alert>
              ) : null}

              <div className={styles.filters}>
                <Tabs
                  value={tab}
                  onChange={(id) => setTab(id as TeamTab)}
                  items={[
                    { id: 'all', label: t('team.tab.all') },
                    { id: 'matched', label: t('team.tab.matched') },
                    { id: 'unmatched', label: t('team.tab.unmatched') },
                  ]}
                />
                <Select
                  className={styles.serviceSelect}
                  value={service}
                  aria-label={t('team.serviceFilter')}
                  onChange={(event) => setService(event.target.value as ServiceFilter)}
                >
                  <option value="all">{t('team.serviceAll')}</option>
                  {serviceKinds.map((kind) => (
                    <option key={kind} value={kind}>
                      {t(sourceNameKey[kind])}
                    </option>
                  ))}
                </Select>
              </div>

              <Stack direction="row" gap={4}>
                <Stack grow>
                  <SearchField
                    placeholder={t('team.search')}
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                  />
                </Stack>
                {bothConnected ? (
                  <Button variant="primary" onClick={() => setMatchOpen(true)}>
                    {t('team.match')}
                  </Button>
                ) : null}
              </Stack>

              {visible.length > 0 ? (
                <Table>
                  <TableHead>
                    <TableRow>
                      <SortHeader
                        column="person"
                        label={t('team.column.person')}
                        sort={sort}
                        onSort={changeSort}
                      />
                      <SortHeader
                        column="email"
                        label={t('team.column.email')}
                        sort={sort}
                        onSort={changeSort}
                      />
                      <SortHeader
                        column="services"
                        label={t('team.column.services')}
                        sort={sort}
                        onSort={changeSort}
                      />
                      <SortHeader
                        column="match"
                        label={t('team.column.actions')}
                        sort={sort}
                        onSort={changeSort}
                      />
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {visible.map((person) => (
                      <TableRow key={person.id}>
                        <TableCell>
                          <button
                            type="button"
                            className={styles.person}
                            onClick={() => setOpenPerson(person)}
                            aria-label={t('people.openCard', { name: person.displayName })}
                          >
                            <Avatar name={person.displayName} src={person.avatarUrl} size="sm" />
                            <Text>{person.displayName}</Text>
                          </button>
                        </TableCell>
                        <TableCell muted>{person.emails[0] ?? t('common.none')}</TableCell>
                        <TableCell>
                          <ServicesCell person={person} />
                        </TableCell>
                        <TableCell>
                          {personHasManualMatch(person, users, manual) ? (
                            <Button
                              size="sm"
                              disabled={saveMatches.isPending}
                              onClick={() => removeManual(person)}
                            >
                              {t('team.unmatch')}
                            </Button>
                          ) : isMatched(person) ? (
                            <Text tone="muted">{t('team.auto')}</Text>
                          ) : (
                            <Text tone="muted">{t('common.none')}</Text>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              ) : null}

              {!people.isPending && !directorySync.isPending && humans.length === 0 ? (
                <EmptyState
                  icon="user"
                  title={t('team.emptyTitle')}
                  description={t('team.emptyDescription')}
                  action={
                    bothConnected ? (
                      <Button variant="primary" onClick={() => setMatchOpen(true)}>
                        {t('team.match')}
                      </Button>
                    ) : null
                  }
                />
              ) : null}
              {humans.length > 0 && visible.length === 0 ? (
                <EmptyState icon="search" title={t('team.emptySearch')} />
              ) : null}
            </Stack>
          ) : null}
        </Page>
      </AppContent>
      <MatchPeopleDialog
        open={matchOpen}
        people={humans}
        saving={saveMatches.isPending}
        error={saveMatches.isError ? t('team.matchSaveFailed') : null}
        onClose={() => setMatchOpen(false)}
        onMatch={savePair}
      />
      <PersonDialog
        person={dialogPerson}
        saving={saveMatches.isPending}
        error={saveMatches.isError ? t('team.personDialog.saveFailed') : null}
        onClose={() => setOpenPerson(null)}
        onChoose={(avatarUrl) => {
          if (!dialogPerson) return;
          saveAvatar(dialogPerson, avatarUrl);
        }}
      />
    </>
  );
}
