import type { Person } from '@tacker/shared';
import { useTranslation } from 'react-i18next';
import { Avatar } from './Avatar';
import { PersonCard } from './PersonCard';
import { Popover } from './Popover';
import { cx } from './cx';
import styles from './PersonAvatar.module.css';

export function PersonAvatar({
  person,
  showName = false,
  size = 'sm',
}: {
  person: Person;
  showName?: boolean;
  size?: 'sm' | 'md';
}) {
  const { t } = useTranslation();
  return (
    <Popover
      align="start"
      trigger={
        <button
          type="button"
          className={cx(styles.trigger, showName && styles.withName)}
          aria-label={t('people.openCard', { name: person.displayName })}
        >
          <Avatar name={person.displayName} src={person.avatarUrl} size={size} />
          {showName ? <span className={styles.name}>{person.displayName}</span> : null}
        </button>
      }
    >
      <PersonCard person={person} />
    </Popover>
  );
}
