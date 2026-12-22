import { cx } from './cx';
import styles from './Divider.module.css';

export function Divider({
  orientation = 'horizontal',
}: {
  orientation?: 'horizontal' | 'vertical';
}) {
  return <hr className={cx(styles.divider, styles[orientation])} />;
}
