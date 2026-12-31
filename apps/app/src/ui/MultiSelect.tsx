import { useMemo, useState } from 'react';
import { Checkbox } from './Checkbox';
import { Chip } from './Chip';
import { Icon } from './Icon';
import { Popover } from './Popover';
import type { ComboboxOption } from './Combobox';
import styles from './Combobox.module.css';

export function MultiSelect({
  options,
  value,
  onChange,
  placeholder,
  emptyLabel,
  disabled,
}: {
  options: ComboboxOption[];
  value: string[];
  onChange: (value: string[]) => void;
  placeholder: string;
  emptyLabel: string;
  disabled?: boolean;
}) {
  const [query, setQuery] = useState('');
  const selected = options.filter((option) => value.includes(option.value));
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return options;
    return options.filter((option) => option.label.toLowerCase().includes(needle));
  }, [options, query]);

  const toggle = (next: string) => {
    onChange(value.includes(next) ? value.filter((item) => item !== next) : [...value, next]);
  };

  return (
    <div className={styles.multi}>
      {selected.length > 0 ? (
        <div className={styles.chips}>
          {selected.map((option) => (
            <Chip
              key={option.value}
              onRemove={() => toggle(option.value)}
              removeLabel={option.label}
            >
              {option.label}
            </Chip>
          ))}
        </div>
      ) : null}
      <Popover
        align="start"
        trigger={
          <button type="button" className={styles.trigger} disabled={disabled}>
            <span className={styles.placeholder}>{placeholder}</span>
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
          <div className={styles.list}>
            {filtered.length === 0 ? <div className={styles.empty}>{emptyLabel}</div> : null}
            {filtered.map((option) => (
              <label key={option.value} className={styles.check}>
                <Checkbox
                  checked={value.includes(option.value)}
                  onChange={() => toggle(option.value)}
                  label={option.label}
                />
              </label>
            ))}
          </div>
        </div>
      </Popover>
    </div>
  );
}
