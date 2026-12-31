import { useMemo, useState } from 'react';
import { cx } from './cx';
import { Icon } from './Icon';
import { IconButton } from './IconButton';
import { Popover } from './Popover';
import {
  addMonths,
  formatIsoDate,
  isSameDay,
  monthMatrix,
  parseIsoDate,
  startOfMonth,
  toIsoDate,
} from './date';
import styles from './DatePicker.module.css';

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

export function DatePicker({
  value,
  onChange,
  placeholder,
  disabled,
  min,
  max,
  clearLabel,
  todayLabel,
  previousLabel,
  nextLabel,
}: {
  value: string | null;
  onChange: (value: string | null) => void;
  placeholder: string;
  disabled?: boolean;
  min?: string;
  max?: string;
  clearLabel: string;
  todayLabel: string;
  previousLabel: string;
  nextLabel: string;
}) {
  const selected = parseIsoDate(value);
  const [month, setMonth] = useState(() => startOfMonth(selected ?? new Date()));
  const days = useMemo(() => monthMatrix(month), [month]);
  const minDate = parseIsoDate(min);
  const maxDate = parseIsoDate(max);

  const isDisabledDay = (day: Date) => {
    if (minDate && day < minDate && !isSameDay(day, minDate)) return true;
    if (maxDate && day > maxDate && !isSameDay(day, maxDate)) return true;
    return false;
  };

  return (
    <div className={styles.wrap}>
      <Popover
        align="start"
        trigger={
          <button type="button" className={styles.trigger} disabled={disabled}>
            <Icon name="calendar" size="sm" />
            <span className={cx(!value && styles.placeholder)}>
              {value ? formatIsoDate(value) : placeholder}
            </span>
          </button>
        }
      >
        <div className={styles.calendar}>
          <div className={styles.head}>
            <IconButton
              label={previousLabel}
              size="sm"
              onClick={() => setMonth(addMonths(month, -1))}
            >
              <Icon name="chevronLeft" size="sm" />
            </IconButton>
            <div className={styles.month}>
              {new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' }).format(month)}
            </div>
            <IconButton label={nextLabel} size="sm" onClick={() => setMonth(addMonths(month, 1))}>
              <Icon name="chevronRight" size="sm" />
            </IconButton>
          </div>
          <div className={styles.week}>
            {WEEKDAYS.map((day) => (
              <span key={day}>{day}</span>
            ))}
          </div>
          <div className={styles.grid}>
            {days.map((day) => {
              const iso = toIsoDate(day);
              const outside = day.getMonth() !== month.getMonth();
              const active = selected ? isSameDay(day, selected) : false;
              return (
                <button
                  key={iso}
                  type="button"
                  className={cx(styles.day, outside && styles.outside, active && styles.active)}
                  disabled={isDisabledDay(day)}
                  onClick={() => onChange(iso)}
                >
                  {day.getDate()}
                </button>
              );
            })}
          </div>
          <div className={styles.footer}>
            <button
              type="button"
              className={styles.link}
              onClick={() => onChange(toIsoDate(new Date()))}
            >
              {todayLabel}
            </button>
            <button type="button" className={styles.link} onClick={() => onChange(null)}>
              {clearLabel}
            </button>
          </div>
        </div>
      </Popover>
    </div>
  );
}
