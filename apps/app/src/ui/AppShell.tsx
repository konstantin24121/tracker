import type { ReactNode } from 'react';
import styles from './AppShell.module.css';

export function AppShell({
  sidebar,
  panel,
  children,
}: {
  sidebar: ReactNode;
  panel?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={styles.shell}>
      {sidebar}
      <div className={styles.main}>{children}</div>
      {panel}
    </div>
  );
}

export function AppContent({ children }: { children: ReactNode }) {
  return <div className={styles.content}>{children}</div>;
}
