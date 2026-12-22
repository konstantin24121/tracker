import type { ReactNode } from 'react';
import styles from './Panel.module.css';

export function Panel({
  title,
  actions,
  children,
}: {
  title: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <aside className={styles.panel}>
      <div className={styles.header}>
        <h2 className={styles.title}>{title}</h2>
        {actions}
      </div>
      <div className={styles.body}>{children}</div>
    </aside>
  );
}
