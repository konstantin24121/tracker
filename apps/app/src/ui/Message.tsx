import type { ReactNode } from 'react';
import { cx } from './cx';
import styles from './Message.module.css';

export function MessageThread({ children }: { children: ReactNode }) {
  return <div className={styles.thread}>{children}</div>;
}

export function Message({ role, children }: { role: 'user' | 'assistant'; children: ReactNode }) {
  return (
    <div className={cx(styles.row, styles[role])}>
      <div className={styles.bubble}>{children}</div>
    </div>
  );
}
