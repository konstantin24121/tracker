import { createContext, useContext, type ReactNode } from 'react';
import { cx } from './cx';
import styles from './Radio.module.css';

type RadioGroupContextValue = {
  name: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
};

const RadioGroupContext = createContext<RadioGroupContextValue | null>(null);

export function RadioGroup({
  name,
  value,
  onChange,
  disabled,
  orientation = 'column',
  children,
}: {
  name: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  orientation?: 'column' | 'row';
  children: ReactNode;
}) {
  return (
    <RadioGroupContext.Provider value={{ name, value, onChange, disabled }}>
      <div className={cx(styles.group, orientation === 'row' && styles.row)} role="radiogroup">
        {children}
      </div>
    </RadioGroupContext.Provider>
  );
}

export function Radio({
  value,
  label,
  disabled,
}: {
  value: string;
  label: string;
  disabled?: boolean;
}) {
  const group = useContext(RadioGroupContext);
  const checked = group?.value === value;
  const isDisabled = Boolean(disabled || group?.disabled);

  return (
    <label className={cx(styles.item, isDisabled && styles.disabled)}>
      <span className={cx(styles.dot, checked && styles.checked)}>
        <input
          type="radio"
          className={styles.input}
          name={group?.name}
          value={value}
          checked={checked}
          disabled={isDisabled}
          onChange={() => group?.onChange(value)}
        />
        {checked ? <span className={styles.mark} /> : null}
      </span>
      <span className={styles.label}>{label}</span>
    </label>
  );
}
