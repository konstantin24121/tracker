import { cx } from './cx';
import { Icon } from './Icon';
import styles from './Brand.module.css';

export function Brand({
  compact,
  appearance = 'badge',
}: {
  compact?: boolean;
  appearance?: 'badge' | 'plain';
}) {
  return (
    <div className={cx(styles.brand, appearance === 'plain' && styles.plain)}>
      <span className={styles.mark}>
        <Icon name="spark" size={appearance === 'plain' ? 'lg' : 'sm'} />
      </span>
      {compact ? null : <span className={styles.name}>Tacker</span>}
    </div>
  );
}
