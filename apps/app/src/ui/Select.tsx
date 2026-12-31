import type { SelectHTMLAttributes } from 'react';
import { cx } from './cx';
import { Icon } from './Icon';
import styles from './Select.module.css';

export function Select({
  className,
  children,
  invalid,
  compact,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean; compact?: boolean }) {
  return (
    <span className={cx(styles.wrap, compact && styles.compact, className)}>
      <select
        className={cx(styles.select, compact && styles.compactSelect, invalid && styles.invalid)}
        aria-invalid={invalid || undefined}
        {...rest}
      >
        {children}
      </select>
      <Icon name="chevronDown" className={styles.icon} />
    </span>
  );
}
