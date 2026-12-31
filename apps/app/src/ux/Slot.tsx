import type { ReactNode } from 'react';
import type { SourceKind } from '@tacker/shared';
import {
  Avatar,
  Badge,
  DueDate,
  LabelChip,
  Priority,
  Progress,
  SourceIcon,
  StatusDot,
  Text,
  type PriorityLevel,
} from '../ui';
import type { SlotBinding, SlotData, SlotName } from './types';
import styles from './Slot.module.css';

function readString(data: SlotData, field: string): string | null {
  const value = data[field];
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function readNumber(data: SlotData, field: string): number | null {
  const value = data[field];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function isPriority(value: string): value is PriorityLevel {
  return ['highest', 'high', 'medium', 'low', 'lowest'].includes(value);
}

function isSource(value: string): value is SourceKind {
  return value === 'jira' || value === 'gitlab' || value === 'slack';
}

export function renderSlotBinding(
  binding: SlotBinding,
  data: SlotData,
  emptyLabel: string,
): ReactNode {
  if (binding.kind === 'text') {
    const value = readString(data, binding.field);
    return value ? (
      <Text size="sm" tone={binding.tone ?? 'default'}>
        {value}
      </Text>
    ) : null;
  }

  if (binding.kind === 'badge') {
    const value = readString(data, binding.field);
    return value ? <Badge tone={binding.tone ?? 'neutral'}>{value}</Badge> : null;
  }

  if (binding.kind === 'label') {
    const value = data[binding.field];
    const labels = Array.isArray(value) ? value.filter((item) => typeof item === 'string') : [];
    return labels.map((label) => <LabelChip key={label}>{label}</LabelChip>);
  }

  if (binding.kind === 'priority') {
    const value = readString(data, binding.field);
    return value && isPriority(value) ? <Priority level={value} label={value} /> : null;
  }

  if (binding.kind === 'dueDate') {
    const value = readString(data, binding.field);
    return <DueDate value={value} emptyLabel={emptyLabel} overdue={Boolean(data.overdue)} />;
  }

  if (binding.kind === 'assignee') {
    const value = readString(data, binding.field);
    return value ? <Avatar name={value} size="sm" /> : null;
  }

  if (binding.kind === 'progress') {
    const value = readNumber(data, binding.field);
    return value === null ? null : <Progress value={value} />;
  }

  if (binding.kind === 'source') {
    const value = readString(data, binding.field);
    return value && isSource(value) ? <SourceIcon kind={value} /> : null;
  }

  if (binding.kind === 'status') {
    const value = readString(data, binding.field);
    const tone =
      value === 'done'
        ? 'success'
        : value === 'blocked'
          ? 'danger'
          : value === 'risk'
            ? 'warning'
            : 'neutral';
    return <StatusDot tone={tone} />;
  }

  return null;
}

export function Slot({
  name,
  items,
  data,
  emptyLabel,
}: {
  name: SlotName;
  items: SlotBinding[];
  data: SlotData;
  emptyLabel: string;
}) {
  const content = items
    .map((item, index) => {
      const node = renderSlotBinding(item, data, emptyLabel);
      return node ? (
        <span
          key={`${item.kind}-${item.field}-${index}`}
          className={item.kind === 'progress' ? styles.grow : undefined}
        >
          {node}
        </span>
      ) : null;
    })
    .filter(Boolean);

  if (content.length === 0) return null;

  return (
    <div className={styles.slot} data-slot={name}>
      {content}
    </div>
  );
}
