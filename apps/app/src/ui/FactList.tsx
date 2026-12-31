import type { ReactNode } from 'react';
import { cx } from './cx';
import styles from './FactList.module.css';

export function FactList({ children, columns }: { children: ReactNode; columns?: 4 }) {
  return <dl className={cx(styles.list, columns === 4 && styles.columns4)}>{children}</dl>;
}

export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={styles.item}>
      <dt className={styles.label}>{label}</dt>
      <dd className={styles.value}>{children}</dd>
    </div>
  );
}
