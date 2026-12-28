import { cx } from './cx';
import styles from './Avatar.module.css';

export function Avatar({
  name,
  src,
  size = 'md',
}: {
  name: string;
  src?: string | null;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <span className={cx(styles.avatar, styles[size])} aria-hidden="true">
      {src ? (
        <img className={styles.image} src={src} alt="" referrerPolicy="no-referrer" />
      ) : (
        initials || '?'
      )}
    </span>
  );
}
