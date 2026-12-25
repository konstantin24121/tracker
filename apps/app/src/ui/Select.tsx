import type { SelectHTMLAttributes } from 'react';
import { cx } from './cx';
import { Icon } from './Icon';
import styles from './Select.module.css';

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span className={cx(styles.wrap, className)}>
      <select className={styles.select} {...rest}>
        {children}
      </select>
      <Icon name="chevronDown" className={styles.icon} />
    </span>
  );
}
