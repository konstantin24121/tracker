import { Card, Stack } from '../ui';
import { Slot } from './Slot';
import type { SlotData, UserComponentConfig } from './types';
import styles from './WorkItemCard.module.css';

export const workItemCardDefaultConfig: UserComponentConfig = {
  component: 'WorkItemCard',
  slots: [
    {
      name: 'leading',
      items: [
        { kind: 'source', field: 'source' },
        { kind: 'status', field: 'status' },
      ],
    },
    { name: 'title', items: [{ kind: 'text', field: 'title' }] },
    { name: 'subtitle', items: [{ kind: 'text', field: 'key', tone: 'muted' }] },
    {
      name: 'meta',
      items: [
        { kind: 'priority', field: 'priority' },
        { kind: 'dueDate', field: 'dueDate' },
        { kind: 'label', field: 'labels' },
      ],
    },
    {
      name: 'footer',
      items: [
        { kind: 'assignee', field: 'assignee' },
        { kind: 'progress', field: 'progress' },
      ],
    },
  ],
};

export function WorkItemCard({
  config = workItemCardDefaultConfig,
  data,
  emptyLabel,
}: {
  config?: UserComponentConfig;
  data: SlotData;
  emptyLabel: string;
}) {
  const slot = (name: UserComponentConfig['slots'][number]['name']) =>
    config.slots.find((item) => item.name === name);

  return (
    <Card compact className={styles.card}>
      <Stack gap={5}>
        <Slot
          name="leading"
          items={slot('leading')?.items ?? []}
          data={data}
          emptyLabel={emptyLabel}
        />
        <Slot name="title" items={slot('title')?.items ?? []} data={data} emptyLabel={emptyLabel} />
        <Slot
          name="subtitle"
          items={slot('subtitle')?.items ?? []}
          data={data}
          emptyLabel={emptyLabel}
        />
        <Slot name="meta" items={slot('meta')?.items ?? []} data={data} emptyLabel={emptyLabel} />
        <Slot name="aside" items={slot('aside')?.items ?? []} data={data} emptyLabel={emptyLabel} />
        <Slot
          name="footer"
          items={slot('footer')?.items ?? []}
          data={data}
          emptyLabel={emptyLabel}
        />
      </Stack>
    </Card>
  );
}
