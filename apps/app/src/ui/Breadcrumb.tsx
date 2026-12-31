import type { ReactNode } from 'react';
import { Icon } from './Icon';
import styles from './Breadcrumb.module.css';

export function Breadcrumb({
  items,
  label,
}: {
  items: Array<{ id: string; label: ReactNode; href?: string; onClick?: () => void }>;
  label: string;
}) {
  return (
    <nav className={styles.nav} aria-label={label}>
      <ol className={styles.list}>
        {items.map((item, index) => {
          const last = index === items.length - 1;
          return (
            <li key={item.id} className={styles.item}>
              {index > 0 ? <Icon name="chevronRight" size="sm" className={styles.sep} /> : null}
              {last || (!item.href && !item.onClick) ? (
                <span className={styles.current} aria-current={last ? 'page' : undefined}>
                  {item.label}
                </span>
              ) : item.href ? (
                <a className={styles.link} href={item.href}>
                  {item.label}
                </a>
              ) : (
                <button type="button" className={styles.link} onClick={item.onClick}>
                  {item.label}
                </button>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
