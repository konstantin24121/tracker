import { useEffect, useRef, type InputHTMLAttributes } from 'react';
import { cx } from './cx';
import { Icon } from './Icon';
import styles from './Checkbox.module.css';

export function Checkbox({
  checked,
  indeterminate,
  onChange,
  label,
  disabled,
  className,
  ...rest
}: {
  checked?: boolean;
  indeterminate?: boolean;
  onChange?: (checked: boolean) => void;
  label?: string;
  className?: string;
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'onChange' | 'checked'>) {
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (ref.current) ref.current.indeterminate = Boolean(indeterminate);
  }, [indeterminate]);

  const control = (
    <span className={cx(styles.box, checked && styles.checked, indeterminate && styles.mixed)}>
      <input
        ref={ref}
        type="checkbox"
        className={styles.input}
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange?.(event.target.checked)}
        {...rest}
      />
      {indeterminate ? (
        <Icon name="minus" size="sm" />
      ) : checked ? (
        <Icon name="check" size="sm" />
      ) : null}
    </span>
  );

  if (!label) return <span className={cx(styles.wrap, className)}>{control}</span>;

  return (
    <label className={cx(styles.row, disabled && styles.disabled, className)}>
      {control}
      <span className={styles.label}>{label}</span>
    </label>
  );
}
