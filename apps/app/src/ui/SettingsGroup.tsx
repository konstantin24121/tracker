import type { ReactNode } from 'react';
import { Badge } from './Badge';
import { Heading } from './Heading';
import { Text } from './Text';
import styles from './SettingsGroup.module.css';

export function SettingsGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={styles.group}>
      <Heading as="h3" size="sm">
        {title}
      </Heading>
      <div className={styles.rows}>{children}</div>
    </section>
  );
}

export function SettingsRow({
  title,
  description,
  badge,
  action,
}: {
  title: string;
  description?: string;
  badge?: string;
  action?: ReactNode;
}) {
  return (
    <div className={styles.row}>
      <div className={styles.copy}>
        <div className={styles.titleLine}>
          <Text as="span" weight="medium">
            {title}
          </Text>
          {badge ? <Badge>{badge}</Badge> : null}
        </div>
        {description ? (
          <Text size="sm" tone="muted">
            {description}
          </Text>
        ) : null}
      </div>
      {action ? <div className={styles.action}>{action}</div> : null}
    </div>
  );
}
