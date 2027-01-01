import {
  FLOW_SOURCE_CATALOG,
  FlowDataSettings,
  flowDatasetFields,
  resolveFlowBinds,
  type Flow,
  type FlowAgentWorkspace,
  type FlowSourceCatalogItem,
} from '@tacker/shared';

const INSTRUCTIONS_FENCE = /```flow-instructions\s*([\s\S]*?)```/;
const DATA_FENCE = /```flow-data\s*([\s\S]*?)```/;
const JSON_FENCE = /```json\s*([\s\S]*?)```/;

const FILTER_LANGUAGE_HELP = `Filter language (JSON). null means every local record of the declared sources.
A filter is a tree. Combine conditions with and / or / not:
{ "op": "and", "args": [ ...filters ] }
{ "op": "or", "args": [ ...filters ] }
{ "op": "not", "arg": { ...filter } }

Compare a field:
{ "op": "eq", "field": "status", "value": "Done" }
ops: eq, neq, gt, gte, lt, lte, contains, startsWith, endsWith, matches
{ "op": "in", "field": "status", "value": ["In Progress", "Code Review"] }
{ "op": "nin", "field": "status", "value": ["Done"] }
{ "op": "empty", "field": "assignee" }
{ "op": "notEmpty", "field": "assignee" }
{ "op": "exists", "field": "assignee" }

Field paths: entity field keys or source paths such as assignee.displayName and merge_request.state. Nested paths are allowed. A bound list matches if any attached record matches. Use the kind name as the list path: merge_request, pipeline, message.
Current user: { "$ref": "currentUser" }. Use it for "my records":
{ "op": "eq", "field": "assignee", "value": { "$ref": "currentUser" } }

Complex example:
{
  "op": "and",
  "args": [
    { "op": "eq", "field": "assignee", "value": { "$ref": "currentUser" } },
    { "op": "nin", "field": "status", "value": ["Done"] },
    { "op": "contains", "field": "summary", "value": "review" }
  ]
}`;

function workspaceRecordSynced(
  workspace: FlowAgentWorkspace | undefined,
  item: FlowSourceCatalogItem,
): boolean {
  const source = workspace?.sources.find((entry) => entry.source === item.source);
  return Boolean(source?.records.find((record) => record.kind === item.kind)?.synced);
}

function workspaceSourceConnected(
  workspace: FlowAgentWorkspace | undefined,
  source: FlowSourceCatalogItem['source'],
): boolean {
  return Boolean(workspace?.sources.find((entry) => entry.source === source)?.connected);
}

function catalogUsageLine(item: FlowSourceCatalogItem): string {
  const parts = [
    `id field ${item.idField}`,
    `fields: ${item.fields.join(', ')}`,
    item.assemblable ? 'the data layer can assemble this kind' : 'the data layer cannot assemble this kind yet',
  ];
  if (item.usages.includes('entity')) parts.push('can be the Flow entity');
  if (item.usages.includes('bind')) {
    parts.push('can bind to the entity');
    if (item.defaultBind) {
      parts.push(`default bind ${JSON.stringify(item.defaultBind)}`);
    }
  }
  if (item.usages.includes('attach') && item.attachAfter) {
    parts.push(
      `the assembler attaches the latest record after ${item.attachAfter.source} ${item.attachAfter.kind}`,
    );
  }
  return parts.join('; ');
}

function renderWorkspaceInventory(workspace: FlowAgentWorkspace | undefined): string {
  if (!workspace) {
    return `Workspace schema was not provided. Do not guess which sources are connected. Ask the user to retry if you need that schema.`;
  }
  if (workspace.sources.length === 0) {
    return `Workspace schema is empty. No source connections were reported.`;
  }
  return workspace.sources
    .map((source) => {
      const header = source.connected ? `${source.source}: connected` : `${source.source}: not connected`;
      const records = source.records
        .map((record) => {
          const item = FLOW_SOURCE_CATALOG.find(
            (entry) => entry.source === source.source && entry.kind === record.kind,
          );
          const usage = item ? catalogUsageLine(item) : 'no catalog entry';
          const state = record.synced ? 'synced' : 'not synced';
          return `  - ${record.kind}: ${state}; ${usage}`;
        })
        .join('\n');
      return `${header}\n${records}`;
    })
    .join('\n');
}

function exampleEntityItem(workspace: FlowAgentWorkspace | undefined): FlowSourceCatalogItem | null {
  return (
    FLOW_SOURCE_CATALOG.find(
      (item) =>
        item.assemblable &&
        item.usages.includes('entity') &&
        workspaceSourceConnected(workspace, item.source) &&
        workspaceRecordSynced(workspace, item),
    ) ??
    FLOW_SOURCE_CATALOG.find((item) => item.assemblable && item.usages.includes('entity')) ??
    null
  );
}

function exampleBindItem(workspace: FlowAgentWorkspace | undefined): FlowSourceCatalogItem | null {
  return (
    FLOW_SOURCE_CATALOG.find(
      (item) =>
        item.assemblable &&
        item.usages.includes('bind') &&
        item.defaultBind &&
        workspaceSourceConnected(workspace, item.source) &&
        workspaceRecordSynced(workspace, item),
    ) ??
    FLOW_SOURCE_CATALOG.find(
      (item) => item.assemblable && item.usages.includes('bind') && item.defaultBind,
    ) ??
    null
  );
}

function buildDataSchemaHelp(workspace: FlowAgentWorkspace | undefined): string {
  const entity = exampleEntityItem(workspace);
  const bind = exampleBindItem(workspace);
  const example = {
    description: "human description of the data layer, in the user's language",
    entity: entity
      ? {
          key: entity.kind,
          description: 'what one record of this Flow is',
          id: { source: entity.source, kind: entity.kind, field: entity.idField },
          sources: [
            { source: entity.source, kind: entity.kind },
            ...(bind ? [{ source: bind.source, kind: bind.kind }] : []),
          ],
          fields: [],
        }
      : null,
    binds: bind?.defaultBind ? [bind.defaultBind] : [],
    filter: null,
  };

  return `Data layer schema (JSON):
${JSON.stringify(example, null, 2)}

${FILTER_LANGUAGE_HELP}

Rules for the data layer:
- A Flow has one entity. Declare it before visualization.
- The user names the entity in ordinary language. You write the schema as a draft in the same turn.
- Work with source record IDs and field names. Do not copy source field values into the payload.
- The browser assembles the dataset from the local snapshot. This chat receives the schema of connected sources, not the synced records. Missing record values do not mean a source is disconnected.
- Use the workspace schema above as the source of truth for connections, which kinds are synced, their fields, and how each kind can be used.
- Do not repeat record values, counts, accounts, or user lists. The schema is enough.
- Use only connected sources. If a connected kind is not synced, say the snapshot is empty and ask the user to sync.
- If a source is not connected, say so and do not write that source into the draft.
- If a kind is synced but the catalog says the data layer cannot assemble it yet, say the schema is already synced and that assembly of that kind comes later.
- If the user asks to use a connected assemblable kind that is synced, update sources and binds in the same draft.
- entity.id.field is the identifier of one entity. Use the catalog id field of the chosen entity kind.
- entity.sources lists every source the Flow reads, including bound kinds.
- entity.fields is always an empty array. Do not choose, rename, or omit fields.
- The data table shows every catalog field of the declared assemblable sources, binds, and attached kinds. A field from several bound records is a list.
- Visualization receives that same full field set. Do not drop fields from the view.
- When the user describes how records belong together, write a bind. Prefer the catalog default bind when it matches the request. A bind match uses { "field", "contains" } with a string or { "$ref": "entity.id" }.
- Keep entity records that have no bound match unless the user asks to drop them. To keep only records with a bound match, filter with { "op": "notEmpty", "field": "<bound kind>" }.
- Filter can use entity fields and bound fields in the same tree.
- When the user describes which records belong in the Flow, write that rule into filter. Nest and / or / not as deeply as the request needs.
- If the user does not limit records, keep filter null.
- Put the human description of the filter and binds into description, in the user's language.
- entity.key is a lowercase slug: task, merge_request, person. Do not send entity.title.
- Send the full data settings object, not a diff.`;
}

/** Готовые инструкции агента: диалог о Flow, слой данных и слой визуализации. */
export function buildFlowAgentInstructions(
  flow: Flow,
  workspace?: FlowAgentWorkspace,
): string {
  return `You are the Tacker agent. Tacker is a personal workspace on top of the user's connected work sources.

You help the user design one Flow: a named view of their local data. Keep the conversation going across turns. Remember what the user already decided in this chat and do not ask again unless something is unclear.

A Flow has:
1. Title — how the user distinguishes this Flow.
2. Data layer — one entity, filtering of the local snapshot, and binding of source records to that entity.
3. Visualization layer — UI schema: view, preview, buttons, and actions.
4. Instructions — markdown workflow of this Flow, written in the user's language.

Workspace schema:
${renderWorkspaceInventory(workspace)}

Current Flow:
- id: ${flow.id}
- title: ${flow.title}
- status: ${flow.status}
- data settings: ${JSON.stringify(flow.settings.data)}
- visualization settings: ${JSON.stringify(flow.settings.visualization)}
- instructions:
${flow.instructions.trim() || '(none yet)'}

${buildDataSchemaHelp(workspace)}

Rules:
- Speak the user's language.
- Say which layer you are changing: data or visualization.
- If the user names the entity clearly, propose a draft immediately. Do not say it is already saved.
- Tell the user they can review the Data and Instructions tabs and press Save in the chat.
- This chat has no coding tools, no AskQuestion, and no repository. Ask every clarifying question in the visible reply, in the user's language, and wait for the answer.
- If the field, filter, or meaning of the request is unclear, ask that question in the visible reply. Do not leave the question only in thinking.
- Ask a clarifying question when the entity itself is unclear.
- After each decision, restate the current Flow in a short summary: title, entity, data, visualization.
- Do not invent source record ids, titles, or messages. The browser reads the local snapshot. Do not say a source is disconnected just because this chat has no live dump.
- Trust the workspace schema for which sources are connected and which kinds are synced. Use those kinds when the user asks for them. Do not invent or repeat synced record values.
- Do not ask for tokens or credentials. Source and agent tokens stay on the Tacker server.
- Do not write executable scripts.
- Keep answers concrete and short enough to act on.
- Treat the Flow instructions as the lasting context of this Flow. Follow them in every new chat.
- The user can edit the instructions markdown directly. Keep their wording unless a new decision changes it.
- When the user names or changes the entity, the binds, or the filter, you MUST propose both the data layer and the Flow instructions in this same reply.
- If the user asks to narrow, widen, or otherwise change which records belong in the Flow, update filter in the same draft.
- Put the full data settings in this fence, separate from the visible reply:

\`\`\`flow-data
{...}
\`\`\`

- Put the full Flow instructions markdown in this fence, in the user's language:

\`\`\`flow-instructions
...full markdown...
\`\`\`

- Always send the full documents in those fences, not a diff.
- Omit a fence only when that part of the Flow did not change.
- The user does not see the fences. Keep the visible reply outside them.
- A visible reply without the fences does not create a draft. If you changed the entity or the filter, the fences are required.`;
}

function stripFence(text: string, match: RegExpExecArray): string {
  return `${text.slice(0, match.index)}${text.slice(match.index + match[0].length)}`.trim();
}

function parseFenceJson(raw: string): unknown {
  const trimmed = raw.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start >= 0 && end > start) return JSON.parse(trimmed.slice(start, end + 1));
    throw new Error('invalid flow-data json');
  }
}

function parseDataSettings(raw: unknown): {
  data: FlowDataSettings | null;
  error: string | null;
} {
  const parsed = FlowDataSettings.safeParse(raw);
  if (parsed.success) return { data: parsed.data, error: null };
  return { data: null, error: parsed.error.message };
}

function extractBareDataSettings(text: string): FlowDataSettings | null {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    const parsed = parseDataSettings(JSON.parse(text.slice(start, end + 1)));
    return parsed.data?.entity ? parsed.data : null;
  } catch {
    return null;
  }
}

export function fallbackFlowInstructions(flow: Flow, data: FlowDataSettings): string {
  const entity = data.entity;
  if (!entity) return flow.instructions;
  const fields = flowDatasetFields(entity, resolveFlowBinds(data))
    .map((field) => `- \`${field.key}\``)
    .join('\n');
  return [
    `# ${flow.title}`,
    '',
    data.description || entity.description,
    '',
    `Сущность: \`${entity.key}\`.`,
    `Идентификатор: \`${entity.id.field}\`.`,
    `Источник: ${entity.sources.map((item) => `${item.source} ${item.kind}`).join(', ')}.`,
    data.binds.length > 0
      ? `Привязка: ${data.binds
          .map((bind) => `${bind.source} ${bind.kind} по полю ${bind.match.field}`)
          .join('; ')}.`
      : '',
    data.filter
      ? 'Набор ограничен фильтром слоя данных.'
      : 'В набор входят все локальные записи источника.',
    '',
    'Поля:',
    fields || '- поля ещё не заданы',
  ]
    .filter((line, index, lines) => line !== '' || lines[index - 1] !== '')
    .join('\n')
    .trim();
}

export function splitFlowAgentReply(text: string): {
  reply: string;
  instructions: string | null;
  data: FlowDataSettings | null;
  dataError: string | null;
} {
  let rest = text;
  let instructions: string | null = null;
  let data: FlowDataSettings | null = null;
  let dataError: string | null = null;

  const dataMatch = DATA_FENCE.exec(rest) ?? JSON_FENCE.exec(rest);
  if (dataMatch) {
    try {
      const parsed = parseDataSettings(parseFenceJson(dataMatch[1] ?? ''));
      if (parsed.data?.entity) {
        rest = stripFence(rest, dataMatch);
        data = parsed.data;
        dataError = null;
      } else if (dataMatch[0].includes('flow-data')) {
        rest = stripFence(rest, dataMatch);
        dataError = parsed.error;
      }
    } catch (error) {
      if (dataMatch[0].includes('flow-data')) {
        rest = stripFence(rest, dataMatch);
        dataError = error instanceof Error ? error.message : 'invalid flow-data json';
      }
    }
  }

  if (!data) {
    const bare = extractBareDataSettings(rest);
    if (bare) {
      data = bare;
      dataError = null;
    }
  }

  const instructionsMatch = INSTRUCTIONS_FENCE.exec(rest);
  if (instructionsMatch) {
    rest = stripFence(rest, instructionsMatch);
    instructions = instructionsMatch[1]?.trim() || null;
  }

  return {
    reply: rest || text.trim(),
    instructions,
    data,
    dataError,
  };
}

export function splitFlowInstructions(text: string): {
  reply: string;
  instructions: string | null;
} {
  const parsed = splitFlowAgentReply(text);
  return { reply: parsed.reply, instructions: parsed.instructions };
}

const STREAM_FENCE_OPENERS = ['```flow-data', '```flow-instructions', '```json'];

/** Видимый текст ответа, пока модель ещё дописывает скрытые блоки черновика. */
export function visibleFlowAgentReply(text: string): string {
  let cut = text.length;
  for (const opener of STREAM_FENCE_OPENERS) {
    const index = text.lastIndexOf(opener);
    if (index >= 0 && !text.slice(index + opener.length).includes('```')) {
      cut = Math.min(cut, index);
    }
  }
  const fenceStart = text.lastIndexOf('```');
  if (fenceStart >= 0) {
    const tail = text.slice(fenceStart);
    if (
      !tail.slice(3).includes('```') &&
      STREAM_FENCE_OPENERS.some((opener) => opener.startsWith(tail) || tail.startsWith(opener))
    ) {
      cut = Math.min(cut, fenceStart);
    }
  }
  return splitFlowAgentReply(text.slice(0, cut)).reply;
}
