import type { SourceKind } from '@tacker/shared';
import { cx } from './cx';
import styles from './SourceIcon.module.css';

export function SourceIcon({
  kind,
  size = 'md',
}: {
  kind: SourceKind;
  size?: 'sm' | 'md' | 'lg';
}) {
  return (
    <span className={cx(styles.mark, styles[size])} aria-hidden="true">
      {kind === 'jira' ? <JiraMark /> : null}
      {kind === 'gitlab' ? <GitLabMark /> : null}
      {kind === 'slack' ? <SlackMark /> : null}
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

function GitLabMark() {
  return (
    <svg className={styles.logo} viewBox="0 0 24 24">
      <path className={styles.gitlabDeep} d="M12 21.4 8.2 9.7h7.6L12 21.4Z" />
      <path className={styles.gitlab} d="M12 21.4 3.3 9.7h4.9L12 21.4Z" />
      <path className={styles.gitlab} d="M12 21.4 20.7 9.7h-4.9L12 21.4Z" />
      <path className={styles.gitlabDeep} d="M3.3 9.7 1.8 14.3c-.2.5 0 1 .4 1.3L12 21.4 3.3 9.7Z" />
      <path
        className={styles.gitlabDeep}
        d="M20.7 9.7 22.2 14.3c.2.5 0 1-.4 1.3L12 21.4 20.7 9.7Z"
      />
      <path className={styles.gitlab} d="M3.3 9.7 5.6 2.8c.2-.5.8-.5 1 0L8.2 9.7H3.3Z" />
      <path className={styles.gitlab} d="M20.7 9.7 18.4 2.8c-.2-.5-.8-.5-1 0L15.8 9.7h4.9Z" />
    </svg>
  );
}

function SlackMark() {
  return (
    <svg className={styles.logo} viewBox="0 0 24 24">
      <path
        className={styles.slackBlue}
        d="M9.1 14.9a1.9 1.9 0 1 1-1.9-1.9h1.9v1.9Zm.9 0a1.9 1.9 0 0 1 3.8 0v4.8a1.9 1.9 0 1 1-3.8 0v-4.8Z"
      />
      <path
        className={styles.slackGreen}
        d="M9.1 9.1a1.9 1.9 0 1 1 1.9-1.9v1.9H9.1Zm0 .9a1.9 1.9 0 0 1 0 3.8H4.3a1.9 1.9 0 1 1 0-3.8h4.8Z"
      />
      <path
        className={styles.slackYellow}
        d="M14.9 9.1a1.9 1.9 0 1 1 1.9 1.9h-1.9V9.1Zm-.9 0a1.9 1.9 0 0 1-3.8 0V4.3a1.9 1.9 0 1 1 3.8 0v4.8Z"
      />
      <path
        className={styles.slackRed}
        d="M14.9 14.9a1.9 1.9 0 1 1-1.9 1.9v-1.9h1.9Zm0-.9a1.9 1.9 0 0 1 0-3.8h4.8a1.9 1.9 0 1 1 0 3.8h-4.8Z"
      />
    </svg>
  );
}
