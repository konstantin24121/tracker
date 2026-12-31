import type { ReactNode } from 'react';
import { cx } from './cx';
import styles from './ScrollArea.module.css';

export function ScrollArea({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx(styles.area, className)}>{children}</div>;
}
