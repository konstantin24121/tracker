import type { ReactNode } from 'react';
import styles from './TopBar.module.css';

export function TopBar({
  title,
  leading,
  actions,
}: {
  title: ReactNode;
  leading?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className={styles.bar}>
      <div className={styles.actions}>
        {leading}
        <h1 className={styles.title}>{title}</h1>
      </div>
      {actions ? <div className={styles.actions}>{actions}</div> : null}
    </header>
  );
}
