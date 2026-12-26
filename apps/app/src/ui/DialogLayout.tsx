import type { ReactNode } from 'react';
import { Heading } from './Heading';
import { Icon } from './Icon';
import { IconButton } from './IconButton';
import styles from './DialogLayout.module.css';

export function DialogHeader({
  title,
  titleId,
  closeLabel,
  onClose,
}: {
  title: string;
  titleId: string;
  closeLabel: string;
  onClose: () => void;
}) {
  return (
    <div className={styles.header}>
      <Heading as="h2" size="sm" id={titleId}>
        {title}
      </Heading>
      <IconButton label={closeLabel} size="sm" onClick={onClose}>
        <Icon name="close" size="sm" />
      </IconButton>
    </div>
  );
}

export function DialogSplit({ nav, children }: { nav: ReactNode; children: ReactNode }) {
  return (
    <div className={styles.body}>
      <nav className={styles.nav}>{nav}</nav>
      <div className={styles.content}>{children}</div>
    </div>
  );
}

export function DialogNavList({ children }: { children: ReactNode }) {
  return <div className={styles.navList}>{children}</div>;
}
