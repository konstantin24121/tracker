import type { InputHTMLAttributes } from 'react';
import { cx } from './cx';
import styles from './Input.module.css';

export function NumberInput({
  className,
  invalid,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'size'> & { invalid?: boolean }) {
  return (
    <input
      type="number"
      className={cx(styles.control, invalid && styles.invalid, className)}
      aria-invalid={invalid || undefined}
      {...rest}
    />
  );
}
