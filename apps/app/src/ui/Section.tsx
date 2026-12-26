import type { ReactNode } from 'react';
import { Stack } from './Stack';
import { Text } from './Text';

export function Section({ title, children }: { title?: ReactNode; children: ReactNode }) {
  return (
    <Stack gap={4}>
      {title ? (
        typeof title === 'string' ? (
          <Text size="sm" tone="muted" weight="medium">
            {title}
          </Text>
        ) : (
          title
        )
      ) : null}
      {children}
    </Stack>
  );
}
