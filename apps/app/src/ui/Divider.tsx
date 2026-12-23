import { cx } from './cx';
import styles from './Divider.module.css';

export function Divider({
  orientation = 'horizontal',
  label,
}: {
  orientation?: 'horizontal' | 'vertical';
  label?: string;
}) {
  if (label) {
    return (
      <div className={styles.labeled} role="separator" aria-label={label}>
        <span className={cx(styles.divider, styles.horizontal)} />
        <span className={styles.label}>{label}</span>
        <span className={cx(styles.divider, styles.horizontal)} />
      </div>
    );
  }

  return <hr className={cx(styles.divider, styles[orientation])} />;
}
