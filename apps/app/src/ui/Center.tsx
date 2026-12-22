import type { ReactNode } from 'react';
import styles from './Center.module.css';

export function Center({ children }: { children: ReactNode }) {
  return (
    <div className={styles.center}>
      <div className={styles.stack}>{children}</div>
    </div>
  );
}
