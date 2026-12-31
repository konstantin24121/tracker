import type { ReactNode } from 'react';
import { cx } from './cx';
import styles from './Code.module.css';

export function Code({ children, className }: { children: ReactNode; className?: string }) {
  return <code className={cx(styles.inline, className)}>{children}</code>;
}

export function CodeBlock({ children, className }: { children: ReactNode; className?: string }) {
  return <pre className={cx(styles.block, className)}>{children}</pre>;
}
