import { cx } from './cx';
import { Icon } from './Icon';
import { formatIsoDate } from './date';
import styles from './DueDate.module.css';

export function DueDate({
  value,
  overdue,
  emptyLabel,
}: {
  value: string | null;
  overdue?: boolean;
  emptyLabel: string;
}) {
  return (
    <span className={cx(styles.due, overdue && styles.overdue, !value && styles.empty)}>
      <Icon name="calendar" size="sm" />
      <span>{value ? formatIsoDate(value) : emptyLabel}</span>
    </span>
  );
}
