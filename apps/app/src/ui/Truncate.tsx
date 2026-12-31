import type { ReactNode } from 'react';
import { cx } from './cx';
import styles from './Truncate.module.css';

export function Truncate({
  children,
  lines = 1,
  className,
}: {
  children: ReactNode;
  lines?: 1 | 2 | 3;
  className?: string;
}) {
  return (
    <span
      className={cx(styles.truncate, lines > 1 && styles.multi, styles[`lines${lines}`], className)}
    >
      {children}
    </span>
  );
}
