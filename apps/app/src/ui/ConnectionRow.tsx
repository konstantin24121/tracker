import type { ReactNode } from 'react';
import type { SourceKind } from '@tacker/shared';
import { Icon } from './Icon';
import { SourceIcon } from './SourceIcon';
import styles from './ConnectionRow.module.css';

export function ConnectionRow({
  kind,
  title,
  meta,
  description,
  status,
  onClick,
}: {
  kind: SourceKind;
  title: string;
  meta: string;
  description: string;
  status?: ReactNode;
  onClick: () => void;
}) {
  return (
    <button type="button" className={styles.row} onClick={onClick}>
      <SourceIcon kind={kind} />
      <span className={styles.copy}>
        <span className={styles.title}>{title}</span>
        <span className={styles.meta}>{meta}</span>
        <span className={styles.description}>{description}</span>
      </span>
      <span className={styles.trailing}>
        {status}
        <Icon name="chevronRight" size="sm" />
      </span>
    </button>
  );
}
