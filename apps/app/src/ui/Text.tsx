import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from './cx';
import styles from './Text.module.css';

export function Text({
  as: Tag = 'p',
  size = 'md',
  tone = 'default',
  weight,
  className,
  children,
  ...rest
}: {
  as?: 'p' | 'span' | 'div' | 'label';
  size?: 'xs' | 'sm' | 'md' | 'lg';
  tone?: 'default' | 'muted' | 'faint' | 'danger' | 'success';
  weight?: 'medium' | 'semibold';
  className?: string;
  children?: ReactNode;
} & HTMLAttributes<HTMLElement>) {
  return (
    <Tag
      className={cx(styles.text, styles[size], styles[tone], weight && styles[weight], className)}
      {...rest}
    >
      {children}
    </Tag>
  );
}
