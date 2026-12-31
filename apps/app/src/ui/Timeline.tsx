import type { ReactNode } from 'react';
import { cx } from './cx';
import styles from './Timeline.module.css';

export function Timeline({ children }: { children: ReactNode }) {
  return <ol className={styles.timeline}>{children}</ol>;
}

export function TimelineItem({
  title,
  time,
  children,
  tone = 'neutral',
}: {
  title: ReactNode;
  time?: ReactNode;
  children?: ReactNode;
  tone?: 'neutral' | 'accent' | 'success' | 'warning' | 'danger';
}) {
  return (
    <li className={styles.item}>
      <span className={cx(styles.dot, styles[tone])} />
      <div className={styles.body}>
        <div className={styles.head}>
          <div className={styles.title}>{title}</div>
          {time ? <div className={styles.time}>{time}</div> : null}
        </div>
        {children ? <div className={styles.content}>{children}</div> : null}
      </div>
    </li>
  );
}
