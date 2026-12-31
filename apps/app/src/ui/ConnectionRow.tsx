import type { ReactNode } from 'react';
import type { SourceKind } from '@tacker/shared';
import { Icon } from './Icon';
import { SourceIcon } from './SourceIcon';
import { Text } from './Text';
import styles from './ConnectionRow.module.css';

export function ConnectionRow({
  kind,
  leading,
  title,
  meta,
  description,
  status,
  onClick,
}: {
  kind?: SourceKind;
  leading?: ReactNode;
  title: string;
  meta: string;
  description: string;
  status?: ReactNode;
  onClick: () => void;
}) {
  return (
    <button type="button" className={styles.row} onClick={onClick}>
      {leading ?? (kind ? <SourceIcon kind={kind} /> : null)}
      <span className={styles.copy}>
        <Text as="span" weight="medium">
          {title}
        </Text>
        <Text as="span" size="sm" tone="muted">
          {meta}
        </Text>
        <Text as="span" size="sm" tone="muted">
          {description}
        </Text>
      </span>
      <span className={styles.trailing}>
        {status}
        <Icon name="chevronRight" size="sm" />
      </span>
    </button>
  );
}
