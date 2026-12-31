import { useId, type InputHTMLAttributes } from 'react';
import { cx } from './cx';
import { Icon } from './Icon';
import styles from './FileField.module.css';

export function FileField({
  label,
  hint,
  className,
  disabled,
  ...rest
}: {
  label: string;
  hint?: string;
  className?: string;
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const id = useId();

  return (
    <label className={cx(styles.field, disabled && styles.disabled, className)} htmlFor={id}>
      <Icon name="paperclip" size="sm" />
      <span className={styles.copy}>
        <span className={styles.label}>{label}</span>
        {hint ? <span className={styles.hint}>{hint}</span> : null}
      </span>
      <input id={id} type="file" className={styles.input} disabled={disabled} {...rest} />
    </label>
  );
}
