import { useState } from 'react';
import { cx } from './cx';
import { Icon } from './Icon';
import styles from './ChatThink.module.css';

export function ChatThink({
  label,
  pending,
  children,
}: {
  label: string;
  pending?: boolean;
  children?: string | null;
}) {
  const [open, setOpen] = useState(Boolean(pending));
  const expandable = Boolean(children);

  return (
    <div className={cx(styles.think, pending && styles.pending)}>
      <button
        type="button"
        className={styles.trigger}
        aria-expanded={expandable ? open : undefined}
        disabled={!expandable}
        onClick={() => setOpen((value) => !value)}
      >
        <span className={cx(styles.dot, pending && styles.pulse)} />
        <span>{label}</span>
        {expandable ? <Icon name={open ? 'chevronUp' : 'chevronDown'} size="sm" /> : null}
      </button>
      {expandable && open ? <div className={styles.body}>{children}</div> : null}
    </div>
  );
}
