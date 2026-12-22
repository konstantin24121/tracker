import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from './cx';
import styles from './Stack.module.css';

export function Stack({
  direction = 'column',
  gap = 6,
  grow,
  align,
  className,
  children,
  ...rest
}: {
  direction?: 'column' | 'row';
  gap?: 2 | 4 | 5 | 6 | 7 | 9;
  grow?: boolean;
  align?: 'center' | 'between' | 'stretch';
  children?: ReactNode;
} & HTMLAttributes<HTMLDivElement>) {
  const gapClass = {
    2: styles.gap2,
    4: styles.gap4,
    5: styles.gap5,
    6: styles.gap6,
    7: styles.gap7,
    9: styles.gap9,
  }[gap];

  return (
    <div
      className={cx(
        styles.stack,
        styles[direction],
        gapClass,
        grow && styles.grow,
        align === 'center' && styles.center,
        align === 'between' && styles.between,
        align === 'stretch' && styles.stretch,
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}
