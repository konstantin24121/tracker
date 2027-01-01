import { z } from 'zod';

const FLOW_FILTER_MAX_DEPTH = 8;
const FLOW_FILTER_MAX_NODES = 64;
const FLOW_FILTER_MAX_ARGS = 16;
const FLOW_FILTER_MAX_LIST = 40;
const FLOW_FILTER_MAX_TEXT = 200;

/** Ссылка на текущего пользователя Tacker в сравнении фильтра. */
export const FlowFilterCurrentUser = z.object({
  $ref: z.literal('currentUser'),
});
export type FlowFilterCurrentUser = z.infer<typeof FlowFilterCurrentUser>;

export const FlowFilterScalar = z.union([
  z.string().max(FLOW_FILTER_MAX_TEXT),
  z.number(),
  z.boolean(),
  z.null(),
  FlowFilterCurrentUser,
]);
export type FlowFilterScalar = z.infer<typeof FlowFilterScalar>;

export type FlowFilter =
  | { op: 'and'; args: FlowFilter[] }
  | { op: 'or'; args: FlowFilter[] }
  | { op: 'not'; arg: FlowFilter }
  | {
      op: 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'contains' | 'startsWith' | 'endsWith' | 'matches';
      field: string;
      value: FlowFilterScalar;
    }
  | { op: 'in' | 'nin'; field: string; value: FlowFilterScalar[] }
  | { op: 'empty' | 'notEmpty' | 'exists'; field: string };

const FlowFilterField = z.string().min(1).max(80);

export const FlowFilter: z.ZodType<FlowFilter> = z.lazy(() =>
  z.union([
    z.object({
      op: z.literal('and'),
      args: z.array(FlowFilter).min(1).max(FLOW_FILTER_MAX_ARGS),
    }),
    z.object({
      op: z.literal('or'),
      args: z.array(FlowFilter).min(1).max(FLOW_FILTER_MAX_ARGS),
    }),
    z.object({
      op: z.literal('not'),
      arg: FlowFilter,
    }),
    z.object({
      op: z.enum([
        'eq',
        'neq',
        'gt',
        'gte',
        'lt',
        'lte',
        'contains',
        'startsWith',
        'endsWith',
        'matches',
      ]),
      field: FlowFilterField,
      value: FlowFilterScalar,
    }),
    z.object({
      op: z.enum(['in', 'nin']),
      field: FlowFilterField,
      value: z.array(FlowFilterScalar).min(1).max(FLOW_FILTER_MAX_LIST),
    }),
    z.object({
      op: z.enum(['empty', 'notEmpty', 'exists']),
      field: FlowFilterField,
    }),
  ]),
);

export function flowFilterSize(filter: FlowFilter, depth = 1): { depth: number; nodes: number } {
  if (filter.op === 'and' || filter.op === 'or') {
    return filter.args.reduce(
      (acc, item) => {
        const size = flowFilterSize(item, depth + 1);
        return {
          depth: Math.max(acc.depth, size.depth),
          nodes: acc.nodes + size.nodes,
        };
      },
      { depth, nodes: 1 },
    );
  }
  if (filter.op === 'not') {
    const size = flowFilterSize(filter.arg, depth + 1);
    return { depth: size.depth, nodes: size.nodes + 1 };
  }
  return { depth, nodes: 1 };
}

export function isFlowFilterWithinLimits(filter: FlowFilter): boolean {
  const size = flowFilterSize(filter);
  return size.depth <= FLOW_FILTER_MAX_DEPTH && size.nodes <= FLOW_FILTER_MAX_NODES;
}

export const FlowFilterSettings = FlowFilter.nullable().superRefine((filter, ctx) => {
  if (filter && !isFlowFilterWithinLimits(filter)) {
    ctx.addIssue({
      code: 'custom',
      message: 'Filter is too deep or too large',
    });
  }
});

export interface FlowFilterCurrentUserValue {
  ids: string[];
  names: string[];
  emails: string[];
}

export interface FlowFilterContext {
  fields: Record<string, unknown>;
  source: Record<string, unknown>;
  currentUser: FlowFilterCurrentUserValue | null;
}

export function flowFilterUsesCurrentUser(filter: FlowFilter | null | undefined): boolean {
  if (!filter) return false;
  if (filter.op === 'and' || filter.op === 'or') {
    return filter.args.some((item) => flowFilterUsesCurrentUser(item));
  }
  if (filter.op === 'not') return flowFilterUsesCurrentUser(filter.arg);
  if (!('value' in filter)) return false;
  const values = Array.isArray(filter.value) ? filter.value : [filter.value];
  return values.some((value) => isCurrentUserRef(value));
}

function isCurrentUserRef(value: unknown): value is FlowFilterCurrentUser {
  return Boolean(value && typeof value === 'object' && '$ref' in value && value.$ref === 'currentUser');
}

function readPath(record: Record<string, unknown>, field: string): unknown {
  return field.split('.').reduce<unknown>((value, part) => {
    if (Array.isArray(value)) {
      return value.flatMap((item) => {
        if (!item || typeof item !== 'object') return [];
        const next = (item as Record<string, unknown>)[part];
        return next === undefined ? [] : [next];
      });
    }
    if (!value || typeof value !== 'object') return undefined;
    return (value as Record<string, unknown>)[part];
  }, record);
}

function readField(context: FlowFilterContext, field: string): unknown {
  if (field.startsWith('fields.')) return readPath(context.fields, field.slice('fields.'.length));
  if (field.startsWith('source.')) return readPath(context.source, field.slice('source.'.length));
  const fromSource = readPath(context.source, field);
  if (fromSource !== undefined) return fromSource;
  return readPath(context.fields, field);
}

function textValues(value: unknown): string[] {
  if (value == null) return [];
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return [String(value)];
  }
  if (Array.isArray(value)) return value.flatMap((item) => textValues(item));
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return ['displayName', 'name', 'accountId', 'emailAddress', 'email', 'username', 'id', 'key']
      .map((key) => record[key])
      .filter((item): item is string | number => typeof item === 'string' || typeof item === 'number')
      .map(String);
  }
  return [];
}

function normalizeText(value: string): string {
  return value.trim().toLowerCase();
}

function currentUserTexts(user: FlowFilterCurrentUserValue | null): string[] {
  if (!user) return [];
  return [...user.ids, ...user.names, ...user.emails].map(normalizeText).filter(Boolean);
}

function comparableTexts(value: unknown, context: FlowFilterContext): string[] {
  if (isCurrentUserRef(value)) return currentUserTexts(context.currentUser);
  return textValues(value).map(normalizeText).filter(Boolean);
}

function isEmptyValue(value: unknown): boolean {
  if (value == null) return true;
  if (typeof value === 'string') return value.trim() === '';
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

function asNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return null;
}

function compareOrdered(left: unknown, right: unknown): number | null {
  const leftNumber = asNumber(left);
  const rightNumber = asNumber(right);
  if (leftNumber != null && rightNumber != null) return leftNumber - rightNumber;
  const leftText = textValues(left)[0];
  const rightText = textValues(right)[0];
  if (leftText == null || rightText == null) return null;
  return leftText.localeCompare(rightText);
}

function valuesEqual(left: unknown, right: unknown, context: FlowFilterContext): boolean {
  if (isCurrentUserRef(right) || isCurrentUserRef(left)) {
    const leftTexts = comparableTexts(left, context);
    const rightTexts = comparableTexts(right, context);
    return leftTexts.some((item) => rightTexts.includes(item));
  }
  if (left == null || right == null) return left == null && right == null;
  if (typeof left === 'boolean' || typeof right === 'boolean') return left === right;
  const leftNumber = asNumber(left);
  const rightNumber = asNumber(right);
  if (leftNumber != null && rightNumber != null && typeof left !== 'string' && typeof right !== 'string') {
    return leftNumber === rightNumber;
  }
  const leftTexts = comparableTexts(left, context);
  const rightTexts = comparableTexts(right, context);
  return leftTexts.some((item) => rightTexts.includes(item));
}

function matchesPattern(value: unknown, pattern: unknown): boolean {
  if (typeof pattern !== 'string' || pattern.length === 0 || pattern.length > FLOW_FILTER_MAX_TEXT) {
    return false;
  }
  try {
    const regex = new RegExp(pattern, 'i');
    return textValues(value).some((item) => regex.test(item));
  } catch {
    return false;
  }
}

/** Проверяет одну запись набора по декларативному фильтру. `null` пропускает все записи. */
export function evaluateFlowFilter(
  filter: FlowFilter | null | undefined,
  context: FlowFilterContext,
): boolean {
  if (!filter) return true;
  switch (filter.op) {
    case 'and':
      return filter.args.every((item) => evaluateFlowFilter(item, context));
    case 'or':
      return filter.args.some((item) => evaluateFlowFilter(item, context));
    case 'not':
      return !evaluateFlowFilter(filter.arg, context);
    case 'empty':
      return isEmptyValue(readField(context, filter.field));
    case 'notEmpty':
    case 'exists':
      return !isEmptyValue(readField(context, filter.field));
    case 'eq':
      return valuesEqual(readField(context, filter.field), filter.value, context);
    case 'neq':
      return !valuesEqual(readField(context, filter.field), filter.value, context);
    case 'in':
      return filter.value.some((item) =>
        valuesEqual(readField(context, filter.field), item, context),
      );
    case 'nin':
      return filter.value.every(
        (item) => !valuesEqual(readField(context, filter.field), item, context),
      );
    case 'contains': {
      const needle = comparableTexts(filter.value, context)[0];
      if (!needle) return false;
      return comparableTexts(readField(context, filter.field), context).some((item) =>
        item.includes(needle),
      );
    }
    case 'startsWith': {
      const needle = comparableTexts(filter.value, context)[0];
      if (!needle) return false;
      return comparableTexts(readField(context, filter.field), context).some((item) =>
        item.startsWith(needle),
      );
    }
    case 'endsWith': {
      const needle = comparableTexts(filter.value, context)[0];
      if (!needle) return false;
      return comparableTexts(readField(context, filter.field), context).some((item) =>
        item.endsWith(needle),
      );
    }
    case 'matches':
      return matchesPattern(readField(context, filter.field), filter.value);
    case 'gt':
    case 'gte':
    case 'lt':
    case 'lte': {
      const compared = compareOrdered(readField(context, filter.field), filter.value);
      if (compared == null) return false;
      if (filter.op === 'gt') return compared > 0;
      if (filter.op === 'gte') return compared >= 0;
      if (filter.op === 'lt') return compared < 0;
      return compared <= 0;
    }
  }
}
