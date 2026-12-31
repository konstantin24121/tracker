import type { ReactNode } from 'react';
import { cx } from './cx';
import styles from './Page.module.css';

export function Page({
  wide,
  table,
  dev,
  align = 'center',
  children,
}: {
  wide?: boolean;
  table?: boolean;
  dev?: boolean;
  align?: 'center' | 'start';
  children: ReactNode;
}) {
  return (
    <div
      className={cx(
        styles.page,
        wide && styles.wide,
        table && styles.table,
        dev && styles.dev,
        align === 'start' && styles.start,
      )}
    >
      {children}
    </div>
  );
}
