import type { ReactNode } from 'react';
import { cx } from './cx';
import { Icon } from './Icon';
import styles from './Alert.module.css';

export function Alert({
  tone = 'info',
  children,
}: {
  tone?: 'info' | 'danger' | 'success' | 'warning';
  children: ReactNode;
}) {
  return (
    <div className={cx(styles.alert, styles[tone])} role={tone === 'danger' ? 'alert' : 'status'}>
      <Icon name={tone === 'danger' || tone === 'warning' ? 'alert' : 'check'} size="sm" />
      <div>{children}</div>
    </div>
  );
}
