import type { InputHTMLAttributes, TextareaHTMLAttributes } from 'react';
import { cx } from './cx';
import { Icon } from './Icon';
import styles from './Input.module.css';

export function Input({
  className,
  size = 'md',
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> & {
  size?: 'md' | 'xl';
}) {
  return <input className={cx(styles.control, size === 'xl' && styles.xl, className)} {...rest} />;
}

export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cx(styles.control, styles.textarea, className)} {...rest} />;
}

export function SearchField({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className={cx(styles.search, className)}>
      <Icon name="search" size="sm" />
      <input className={styles.searchInput} type="search" {...rest} />
    </label>
  );
}
