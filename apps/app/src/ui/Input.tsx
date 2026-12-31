import type { InputHTMLAttributes, TextareaHTMLAttributes } from 'react';
import { cx } from './cx';
import { Icon } from './Icon';
import styles from './Input.module.css';

export function Input({
  className,
  size = 'md',
  invalid,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> & {
  size?: 'sm' | 'md' | 'xl';
  invalid?: boolean;
}) {
  return (
    <input
      className={cx(
        styles.control,
        size === 'sm' && styles.sm,
        size === 'xl' && styles.xl,
        invalid && styles.invalid,
        className,
      )}
      aria-invalid={invalid || undefined}
      {...rest}
    />
  );
}

export function Textarea({
  className,
  invalid,
  ...rest
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }) {
  return (
    <textarea
      className={cx(styles.control, styles.textarea, invalid && styles.invalid, className)}
      aria-invalid={invalid || undefined}
      {...rest}
    />
  );
}

export function SearchField({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className={cx(styles.search, className)}>
      <Icon name="search" size="sm" />
      <input className={styles.searchInput} type="search" {...rest} />
    </label>
  );
}
