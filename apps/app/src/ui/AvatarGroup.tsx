import type { ReactNode } from 'react';
import { cx } from './cx';
import styles from './AvatarGroup.module.css';

export function AvatarGroup({
  children,
  max = 4,
  extraLabel,
}: {
  children: ReactNode[];
  max?: number;
  extraLabel?: string;
}) {
  const visible = children.slice(0, max);
  const extra = children.length - visible.length;

  return (
    <div className={styles.group}>
      {visible.map((child, index) => (
        <span key={index} className={styles.item}>
          {child}
        </span>
      ))}
      {extra > 0 ? (
        <span className={cx(styles.item, styles.extra)} title={extraLabel}>
          +{extra}
        </span>
      ) : null}
    </div>
  );
}
