import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { cx } from './cx';
import styles from './TextLink.module.css';

export function TextLink({
  leading,
  weight = 'medium',
  className,
  children,
  ...rest
}: {
  leading?: ReactNode;
  weight?: 'regular' | 'medium';
} & AnchorHTMLAttributes<HTMLAnchorElement>) {
  return (
    <a className={cx(styles.link, weight === 'regular' && styles.regular, className)} {...rest}>
      {leading}
      {children}
    </a>
  );
}
