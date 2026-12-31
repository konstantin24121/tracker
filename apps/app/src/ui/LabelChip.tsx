import { cx } from './cx';
import styles from './LabelChip.module.css';

export function LabelChip({
  children,
  tone = 'neutral',
}: {
  children: string;
  tone?: 'neutral' | 'accent' | 'success' | 'warning' | 'danger';
}) {
  return <span className={cx(styles.chip, styles[tone])}>{children}</span>;
}
