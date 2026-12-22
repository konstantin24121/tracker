import type { ReactNode } from 'react';
import styles from './Sidebar.module.css';

export function Sidebar({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  return (
    <aside className={styles.sidebar}>
      <div className={styles.body}>{children}</div>
      {footer ? <div className={styles.footer}>{footer}</div> : null}
    </aside>
  );
}

export function SidebarSection({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div className={styles.section}>
      {title ? <div className={styles.sectionTitle}>{title}</div> : null}
      <div className={styles.nav}>{children}</div>
    </div>
  );
}

export function SidebarHint({ children }: { children: ReactNode }) {
  return <div className={styles.hint}>{children}</div>;
}
