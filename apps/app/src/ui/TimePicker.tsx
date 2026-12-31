import type { InputHTMLAttributes } from 'react';
import { cx } from './cx';
import styles from './Input.module.css';

export function TimePicker({
  className,
  invalid,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'size'> & { invalid?: boolean }) {
  return (
    <input
      type="time"
      className={cx(styles.control, invalid && styles.invalid, className)}
      aria-invalid={invalid || undefined}
      {...rest}
    />
  );
}

export function DateTimePicker({
  className,
  invalid,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'size'> & { invalid?: boolean }) {
  return (
    <input
      type="datetime-local"
      className={cx(styles.control, invalid && styles.invalid, className)}
      aria-invalid={invalid || undefined}
      {...rest}
    />
  );
}
