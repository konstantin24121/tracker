import type { ReactNode } from 'react';
import { Stack } from './Stack';
import { Text } from './Text';
import styles from './Identity.module.css';

export function Identity({
  leading,
  title,
  subtitle,
}: {
  leading?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
}) {
  return (
    <Stack direction="row" gap={6} className={styles.identity}>
      {leading}
      <Stack gap={2} grow>
        {typeof title === 'string' ? <Text weight="medium">{title}</Text> : title}
        {subtitle ? (
          typeof subtitle === 'string' ? (
            <Text size="sm" tone="muted">
              {subtitle}
            </Text>
          ) : (
            subtitle
          )
        ) : null}
      </Stack>
    </Stack>
  );
}
