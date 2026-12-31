import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from './cx';
import styles from './Grid.module.css';

export function Grid({
  columns = 2,
  gap = 6,
  className,
  children,
  ...rest
}: {
  columns?: 1 | 2 | 3 | 4;
  gap?: 4 | 5 | 6 | 7 | 8;
  children?: ReactNode;
} & HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cx(styles.grid, styles[`cols${columns}`], styles[`gap${gap}`], className)}
      {...rest}
    >
      {children}
    </div>
  );
}
