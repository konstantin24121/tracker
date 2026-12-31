import type { ReactNode } from 'react';
import { cx } from './cx';
import { Icon, type IconName } from './Icon';
import styles from './NavItem.module.css';

export function NavItem({
  icon,
  children,
  active,
  meta,
  action,
  onClick,
}: {
  icon?: IconName;
  children: ReactNode;
  active?: boolean;
  meta?: ReactNode;
  action?: ReactNode;
  onClick?: () => void;
}) {
  return (
    <div className={cx(styles.row, active && styles.active)}>
      <button type="button" className={styles.item} onClick={onClick}>
        {icon ? <Icon name={icon} size="sm" /> : null}
        <span className={styles.label}>{children}</span>
        {meta ? <span className={styles.meta}>{meta}</span> : null}
      </button>
      {action ? <div className={styles.action}>{action}</div> : null}
    </div>
  );
}
