import type { ReactNode } from 'react';
import { cx } from './cx';
import { Icon, type IconName } from './Icon';
import styles from './NavItem.module.css';

export function NavItem({
  icon,
  children,
  active,
  meta,
  onClick,
}: {
  icon?: IconName;
  children: ReactNode;
  active?: boolean;
  meta?: ReactNode;
  onClick?: () => void;
}) {
  return (
    <button type="button" className={cx(styles.item, active && styles.active)} onClick={onClick}>
      {icon ? <Icon name={icon} size="sm" /> : null}
      <span className={styles.label}>{children}</span>
      {meta ? <span className={styles.meta}>{meta}</span> : null}
    </button>
  );
}
