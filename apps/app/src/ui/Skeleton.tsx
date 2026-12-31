import { cx } from './cx';
import styles from './Skeleton.module.css';

export function Skeleton({
  width,
  height,
  circle,
  className,
}: {
  width?: string;
  height?: string;
  circle?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cx(styles.skeleton, circle && styles.circle, className)}
      style={{ width, height }}
      aria-hidden="true"
    />
  );
}
