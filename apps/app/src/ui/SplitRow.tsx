import type { ReactNode } from 'react';
import { Stack } from './Stack';
import { Text } from './Text';
import styles from './SplitRow.module.css';

export function SplitRow({
  title,
  description,
  hint,
  trailing,
}: {
  title: ReactNode;
  description?: ReactNode;
  hint?: ReactNode;
  trailing?: ReactNode;
}) {
  return (
    <Stack direction="row" gap={7} align="start" className={styles.row}>
      <Stack gap={2} grow>
        {typeof title === 'string' ? <Text weight="medium">{title}</Text> : title}
        {description ? (
          typeof description === 'string' ? (
            <Text size="sm" tone="muted">
              {description}
            </Text>
          ) : (
            description
          )
        ) : null}
        {hint ? (
          typeof hint === 'string' ? (
            <Text size="xs" tone="faint">
              {hint}
            </Text>
          ) : (
            hint
          )
        ) : null}
      </Stack>
      {trailing ? <div className={styles.trailing}>{trailing}</div> : null}
    </Stack>
  );
}
