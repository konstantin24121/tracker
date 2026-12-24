import type { SourceKind } from '@tacker/shared';
import { cx } from './cx';
import { Icon } from './Icon';
import styles from './SourceIcon.module.css';

export function SourceIcon({ kind, size = 'md' }: { kind: SourceKind; size?: 'md' | 'lg' }) {
  return (
    <span className={cx(styles.mark, styles[size])} aria-hidden="true">
      {kind === 'jira' ? <JiraMark /> : <Icon name="plug" size={size === 'lg' ? 'lg' : 'md'} />}
    </span>
  );
}

function JiraMark() {
  return (
    <svg className={styles.logo} viewBox="0 0 24 24">
      <path
        className={styles.jiraDeep}
        d="M11.53 2c0 2.4 1.97 4.35 4.35 4.35h1.78v1.7c0 2.4 1.94 4.34 4.34 4.35V2.84A.84.84 0 0 0 21.16 2H11.53z"
      />
      <path
        className={styles.jira}
        d="M6.77 6.8a4.36 4.36 0 0 0 4.34 4.34h1.8v1.72a4.36 4.36 0 0 0 4.34 4.34V7.63a.84.84 0 0 0-.83-.83H6.77z"
      />
      <path
        className={styles.jiraDeep}
        d="M2 11.6a4.35 4.35 0 0 0 4.34 4.34h1.8v1.72A4.35 4.35 0 0 0 12.48 22v-9.57a.84.84 0 0 0-.84-.83H2z"
      />
    </svg>
  );
}
