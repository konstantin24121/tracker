import type { ReactNode } from 'react';
import styles from './LoginCard.module.css';

export function LoginCard({ children, note }: { children: ReactNode; note?: ReactNode }) {
  return (
    <div className={styles.card}>
      {children}
      {note ? <div className={styles.note}>{note}</div> : null}
    </div>
  );
}
