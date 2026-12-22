import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from './cx';
import styles from './Card.module.css';

export function Card({
  compact,
  className,
  children,
  ...rest
}: {
  compact?: boolean;
  children?: ReactNode;
} & HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cx(styles.card, compact && styles.compact, className)} {...rest}>
      {children}
    </div>
  );
}
