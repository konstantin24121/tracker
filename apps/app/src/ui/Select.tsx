import type { SelectHTMLAttributes } from 'react';
import { cx } from './cx';
import { Icon } from './Icon';
import styles from './Select.module.css';

export function Select({
  className,
  children,
  invalid,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean }) {
  return (
    <span className={cx(styles.wrap, className)}>
      <select
        className={cx(styles.select, invalid && styles.invalid)}
        aria-invalid={invalid || undefined}
        {...rest}
      >
        {children}
      </select>
      <Icon name="chevronDown" className={styles.icon} />
    </span>
  );
}
