import { useState, type ReactNode } from 'react';
import { cx } from './cx';
import { Icon } from './Icon';
import styles from './Accordion.module.css';

export function Accordion({
  items,
  defaultOpen,
}: {
  items: Array<{ id: string; title: ReactNode; content: ReactNode }>;
  defaultOpen?: string;
}) {
  const [open, setOpen] = useState<string | null>(defaultOpen ?? items[0]?.id ?? null);

  return (
    <div className={styles.accordion}>
      {items.map((item) => {
        const expanded = open === item.id;
        return (
          <div key={item.id} className={styles.item}>
            <button
              type="button"
              className={styles.trigger}
              aria-expanded={expanded}
              onClick={() => setOpen(expanded ? null : item.id)}
            >
              <span>{item.title}</span>
              <Icon name={expanded ? 'chevronUp' : 'chevronDown'} size="sm" />
            </button>
            {expanded ? <div className={cx(styles.panel)}>{item.content}</div> : null}
          </div>
        );
      })}
    </div>
  );
}
