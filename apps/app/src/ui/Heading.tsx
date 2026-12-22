import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from './cx';
import styles from './Heading.module.css';

export function Heading({
  as: Tag = 'h2',
  size = 'md',
  className,
  children,
  ...rest
}: {
  as?: 'h1' | 'h2' | 'h3';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  children?: ReactNode;
} & HTMLAttributes<HTMLHeadingElement>) {
  return (
    <Tag className={cx(styles.heading, styles[size], className)} {...rest}>
      {children}
    </Tag>
  );
}
