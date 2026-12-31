import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from 'react';
import { cx } from './cx';
import styles from './Button.module.css';

type ButtonOwnProps = {
  variant?: 'primary' | 'secondary' | 'soft' | 'ghost' | 'danger' | 'contrast';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  icon?: ReactNode;
  fullWidth?: boolean;
  pill?: boolean;
  loading?: boolean;
  className?: string;
  children?: ReactNode;
};

type ButtonAsButton = ButtonOwnProps &
  ButtonHTMLAttributes<HTMLButtonElement> & {
    href?: undefined;
  };

type ButtonAsLink = ButtonOwnProps &
  AnchorHTMLAttributes<HTMLAnchorElement> & {
    href: string;
  };

export function Button(props: ButtonAsButton | ButtonAsLink) {
  const {
    variant = 'secondary',
    size = 'md',
    icon,
    fullWidth,
    pill,
    loading,
    className,
    children,
    ...rest
  } = props;
  const classNames = cx(
    styles.button,
    styles[variant],
    styles[size],
    fullWidth && styles.fullWidth,
    pill && styles.pill,
    loading && styles.loading,
    className,
  );

  if ('href' in rest && rest.href) {
    return (
      <a className={classNames} {...rest}>
        {icon}
        {children}
      </a>
    );
  }

  const buttonProps = rest as ButtonHTMLAttributes<HTMLButtonElement>;
  return (
    <button
      type={buttonProps.type ?? 'button'}
      className={classNames}
      {...buttonProps}
      disabled={buttonProps.disabled || loading}
      aria-busy={loading || undefined}
    >
      {icon}
      {children}
    </button>
  );
}
