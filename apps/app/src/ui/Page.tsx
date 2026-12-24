import type { ReactNode } from 'react';
import { cx } from './cx';
import styles from './Page.module.css';

export function Page({
  wide,
  table,
  align = 'center',
  children,
}: {
  wide?: boolean;
  table?: boolean;
  align?: 'center' | 'start';
  children: ReactNode;
}) {
  return (
    <div
      className={cx(
        styles.page,
        wide && styles.wide,
        table && styles.table,
        align === 'start' && styles.start,
      )}
    >
      {children}
    </div>
  );
}
