import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from './cx';
import styles from './Stack.module.css';

export function Stack({
  direction = 'column',
  gap = 6,
  grow,
  wrap,
  align,
  justify,
  className,
  children,
  ...rest
}: {
  direction?: 'column' | 'row';
  gap?: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
  grow?: boolean;
  wrap?: boolean;
  align?: 'start' | 'center' | 'between' | 'stretch';
  justify?: 'between' | 'center';
  children?: ReactNode;
} & HTMLAttributes<HTMLDivElement>) {
  const gapClass = {
    1: styles.gap1,
    2: styles.gap2,
    3: styles.gap3,
    4: styles.gap4,
    5: styles.gap5,
    6: styles.gap6,
    7: styles.gap7,
    8: styles.gap8,
    9: styles.gap9,
  }[gap];

  return (
    <div
      className={cx(
        styles.stack,
        styles[direction],
        gapClass,
        grow && styles.grow,
        wrap && styles.wrap,
        align === 'start' && styles.start,
        align === 'center' && styles.center,
        align === 'between' && styles.between,
        align === 'stretch' && styles.stretch,
        justify === 'between' && styles.between,
        justify === 'center' && styles.justifyCenter,
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}
