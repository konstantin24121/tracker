import type { ReactNode } from 'react';
import { Heading } from './Heading';
import { Stack } from './Stack';
import { Text } from './Text';

export function Hero({
  leading,
  title,
  meta,
  description,
}: {
  leading?: ReactNode;
  title: ReactNode;
  meta?: ReactNode;
  description?: ReactNode;
}) {
  return (
    <Stack direction="row" gap={7} align="start">
      {leading}
      <Stack gap={3} grow>
        {typeof title === 'string' ? (
          <Heading as="h2" size="lg">
            {title}
          </Heading>
        ) : (
          title
        )}
        {meta ? (
          typeof meta === 'string' ? (
            <Text size="sm" tone="muted">
              {meta}
            </Text>
          ) : (
            meta
          )
        ) : null}
        {description ? (
          typeof description === 'string' ? (
            <Text tone="muted">{description}</Text>
          ) : (
            description
          )
        ) : null}
      </Stack>
    </Stack>
  );
}
