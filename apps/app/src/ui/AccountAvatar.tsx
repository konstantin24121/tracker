import type { SourceKind } from '@tacker/shared';
import { Avatar } from './Avatar';
import { SourceIcon } from './SourceIcon';
import styles from './AccountAvatar.module.css';

export function AccountAvatar({
  name,
  src,
  kind,
}: {
  name: string;
  src?: string | null;
  kind: SourceKind;
}) {
  return (
    <span className={styles.wrap}>
      <Avatar name={name} src={src} />
      <span className={styles.badge}>
        <SourceIcon kind={kind} size="sm" />
      </span>
    </span>
  );
}
