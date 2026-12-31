import { cx } from './cx';
import { Icon } from './Icon';
import styles from './Priority.module.css';

export type PriorityLevel = 'highest' | 'high' | 'medium' | 'low' | 'lowest';

export function Priority({ level, label }: { level: PriorityLevel; label: string }) {
  return (
    <span className={cx(styles.priority, styles[level])} title={label}>
      <Icon name="flag" size="sm" />
      <span>{label}</span>
    </span>
  );
}
