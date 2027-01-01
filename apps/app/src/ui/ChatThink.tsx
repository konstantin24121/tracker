import { useEffect, useState } from 'react';
import { cx } from './cx';
import { Icon } from './Icon';
import styles from './ChatThink.module.css';

function readDurationMs(name: string): number {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  if (raw.endsWith('ms')) return Number.parseFloat(raw);
  if (raw.endsWith('s')) return Number.parseFloat(raw) * 1000;
  return Number.parseFloat(raw);
}

export function ChatThink({
  label,
  labels,
  pending,
  children,
}: {
  label: string;
  labels?: string[];
  pending?: boolean;
  children?: string | null;
}) {
  const phrases = pending && labels && labels.length > 0 ? labels : [label];
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const expandable = Boolean(children);
  const showBody = Boolean(children) && open;
  const shown = phrases[index % phrases.length] ?? label;

  useEffect(() => {
    setIndex(0);
  }, [pending, phrases.join('\0')]);

  useEffect(() => {
    if (!pending || phrases.length < 2) return;
    const ms = readDurationMs('--duration-think-phrase');
    if (!Number.isFinite(ms) || ms <= 0) return;
    const id = window.setInterval(() => {
      setIndex((value) => (value + 1) % phrases.length);
    }, ms);
    return () => window.clearInterval(id);
  }, [pending, phrases.length]);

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
        <span>{shown}</span>
        {expandable ? <Icon name={open ? 'chevronUp' : 'chevronDown'} size="sm" /> : null}
      </button>
      {showBody ? <div className={styles.body}>{children}</div> : null}
    </div>
  );
}
