import type { ReactNode } from 'react';
import { cx } from './cx';
import { Text } from './Text';
import styles from './List.module.css';

export function List({ children }: { children: ReactNode }) {
  return <ul className={styles.list}>{children}</ul>;
}

export function ListItem({
  leading,
  title,
  subtitle,
  trailing,
  selected,
  onClick,
}: {
  leading?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  trailing?: ReactNode;
  selected?: boolean;
  onClick?: () => void;
}) {
  const content = (
    <>
      {leading}
      <div className={styles.body}>
        <Text>{title}</Text>
        {subtitle ? (
          <Text size="sm" tone="muted">
            {subtitle}
          </Text>
        ) : null}
      </div>
      {trailing}
    </>
  );

  if (onClick) {
    return (
      <li>
        <button
          type="button"
          className={cx(styles.item, styles.button, selected && styles.selected)}
          onClick={onClick}
        >
          {content}
        </button>
      </li>
    );
  }

  return <li className={styles.item}>{content}</li>;
}
