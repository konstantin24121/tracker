import type { ReactNode } from 'react';
import { Heading } from './Heading';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import styles from './EmptyState.module.css';

export function EmptyState({
  icon = 'spark',
  title,
  description,
  action,
}: {
  icon?: IconName;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className={styles.empty}>
      <div className={styles.icon}>
        <Icon name={icon} size="lg" />
      </div>
      <Heading as="h2" size="sm" className={styles.title}>
        {title}
      </Heading>
      {description ? (
        <Text tone="muted" className={styles.description}>
          {description}
        </Text>
      ) : null}
      {action}
    </div>
  );
}
