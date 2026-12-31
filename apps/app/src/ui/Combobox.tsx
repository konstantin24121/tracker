import { useMemo, useState } from 'react';
import { cx } from './cx';
import { Icon } from './Icon';
import { Popover } from './Popover';
import styles from './Combobox.module.css';

export type ComboboxOption = { value: string; label: string };

export function Combobox({
  options,
  value,
  onChange,
  placeholder,
  emptyLabel,
  disabled,
}: {
  options: ComboboxOption[];
  value: string | null;
  onChange: (value: string | null) => void;
  placeholder: string;
  emptyLabel: string;
  disabled?: boolean;
}) {
  const [query, setQuery] = useState('');
  const selected = options.find((option) => option.value === value);
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return options;
    return options.filter((option) => option.label.toLowerCase().includes(needle));
  }, [options, query]);

  return (
    <div className={styles.wrap}>
      <Popover
        align="start"
        trigger={
          <button type="button" className={styles.trigger} disabled={disabled}>
            <span className={cx(!selected && styles.placeholder)}>
              {selected?.label ?? placeholder}
            </span>
            <Icon name="chevronDown" size="sm" />
          </button>
        }
      >
        <div className={styles.panel}>
          <input
            className={styles.search}
            value={query}
            placeholder={placeholder}
            onChange={(event) => setQuery(event.target.value)}
          />
          <div className={styles.list} role="listbox">
            {filtered.length === 0 ? <div className={styles.empty}>{emptyLabel}</div> : null}
            {filtered.map((option) => (
              <button
                key={option.value}
                type="button"
                role="option"
                aria-selected={option.value === value}
                className={cx(styles.option, option.value === value && styles.active)}
                onClick={() => onChange(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      </Popover>
    </div>
  );
}
