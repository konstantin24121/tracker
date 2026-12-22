import { Avatar } from './Avatar';
import { Icon } from './Icon';
import styles from './UserChip.module.css';

export function UserChip({
  name,
  email,
  avatarUrl,
}: {
  name: string;
  email?: string;
  avatarUrl?: string | null;
}) {
  return (
    <button type="button" className={styles.chip}>
      <Avatar name={name} src={avatarUrl} size="sm" />
      <span className={styles.meta}>
        <span className={styles.name}>{name}</span>
        {email ? <span className={styles.email}>{email}</span> : null}
      </span>
      <Icon name="chevronDown" size="sm" />
    </button>
  );
}
