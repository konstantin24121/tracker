import { cx } from './cx';
import styles from './StatusDot.module.css';

export function StatusDot({
  tone = 'neutral',
}: {
  tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'accent';
}) {
  return <span className={cx(styles.dot, styles[tone])} />;
}
