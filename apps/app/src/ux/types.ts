export type SlotName = 'leading' | 'title' | 'subtitle' | 'meta' | 'footer' | 'aside';

export type SlotBinding =
  | { kind: 'text'; field: string; tone?: 'default' | 'muted' | 'faint' }
  | { kind: 'badge'; field: string; tone?: 'neutral' | 'accent' | 'success' | 'warning' | 'danger' }
  | { kind: 'label'; field: string }
  | { kind: 'priority'; field: string }
  | { kind: 'dueDate'; field: string }
  | { kind: 'assignee'; field: string }
  | { kind: 'progress'; field: string }
  | { kind: 'source'; field: string }
  | { kind: 'status'; field: string };

export type SlotConfig = {
  name: SlotName;
  items: SlotBinding[];
};

export type UserComponentConfig = {
  component: string;
  slots: SlotConfig[];
};

export type SlotData = Record<string, unknown>;
