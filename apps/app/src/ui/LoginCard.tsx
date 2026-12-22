import type { ReactNode } from 'react';
import { Card } from './Card';
import styles from './LoginCard.module.css';

export function LoginCard({ children }: { children: ReactNode }) {
  return (
    <Card className={styles.card}>
      <div className={styles.copy}>{children}</div>
    </Card>
  );
}
