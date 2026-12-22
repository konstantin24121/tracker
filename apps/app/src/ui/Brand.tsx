import { Icon } from './Icon';
import styles from './Brand.module.css';

export function Brand({ compact }: { compact?: boolean }) {
  return (
    <div className={styles.brand}>
      <span className={styles.mark}>
        <Icon name="spark" size="sm" />
      </span>
      {compact ? null : <span className={styles.name}>Tacker</span>}
    </div>
  );
}
