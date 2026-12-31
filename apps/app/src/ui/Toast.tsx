import type { ReactNode } from 'react';
import { cx } from './cx';
import { Icon } from './Icon';
import { IconButton } from './IconButton';
import styles from './Toast.module.css';

export type ToastTone = 'info' | 'success' | 'warning' | 'danger';

export function ToastViewport({ children }: { children: ReactNode }) {
  return <div className={styles.viewport}>{children}</div>;
}

export function Toast({
  tone = 'info',
  title,
  children,
  dismissLabel,
  onDismiss,
}: {
  tone?: ToastTone;
  title: string;
  children?: ReactNode;
  dismissLabel: string;
  onDismiss?: () => void;
}) {
  return (
    <div className={cx(styles.toast, styles[tone])} role="status">
      <div className={styles.body}>
        <div className={styles.title}>{title}</div>
        {children ? <div className={styles.content}>{children}</div> : null}
      </div>
      {onDismiss ? (
        <IconButton label={dismissLabel} size="sm" onClick={onDismiss}>
          <Icon name="close" size="sm" />
        </IconButton>
      ) : null}
    </div>
  );
}
