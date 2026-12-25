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
  const label = email ? `${name} · ${email}` : name;

  return (
    <button type="button" className={styles.chip}>
      <Avatar name={name} src={avatarUrl} size="sm" />
      <span className={styles.label}>{label}</span>
      <Icon name="chevronDown" size="sm" />
    </button>
  );
}
