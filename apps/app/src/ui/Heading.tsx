import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from './cx';
import styles from './Heading.module.css';

export function Heading({
  as: Tag = 'h2',
  size = 'md',
  family = 'sans',
  weight,
  className,
  children,
  ...rest
}: {
  as?: 'h1' | 'h2' | 'h3';
  size?: 'sm' | 'md' | 'lg' | 'display';
  family?: 'sans' | 'serif';
  weight?: 'regular' | 'medium' | 'semibold';
  className?: string;
  children?: ReactNode;
} & HTMLAttributes<HTMLHeadingElement>) {
  return (
    <Tag
      className={cx(
        styles.heading,
        styles[size],
        family === 'serif' && styles.serif,
        weight && styles[weight],
        className,
      )}
      {...rest}
    >
      {children}
    </Tag>
  );
}
