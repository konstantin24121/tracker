import { FlowDataSettings, type Flow } from '@tacker/shared';

const INSTRUCTIONS_FENCE = /```flow-instructions\s*([\s\S]*?)```/;
const DATA_FENCE = /```flow-data\s*([\s\S]*?)```/;
const JSON_FENCE = /```json\s*([\s\S]*?)```/;

const DATA_SCHEMA_HELP = `Data layer schema (JSON):
{
  "description": "human description of the data layer, in the user's language",
  "entity": {
    "key": "task",
    "title": "Task",
    "description": "what one record of this Flow is",
    "id": { "source": "jira", "kind": "issue", "field": "key" },
    "sources": [{ "source": "jira", "kind": "issue" }],
    "fields": [
      { "key": "key", "title": "Key", "source": "jira", "kind": "issue", "field": "key" },
      { "key": "summary", "title": "Summary", "source": "jira", "kind": "issue", "field": "summary" },
      { "key": "status", "title": "Status", "source": "jira", "kind": "issue", "field": "status" },
      { "key": "assignee", "title": "Assignee", "source": "jira", "kind": "issue", "field": "assignee" }
    ]
  },
  "filter": null
}

Filter language (JSON). null means every local record of the declared sources.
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

Field paths: entity field keys (status, assignee, summary) or source paths (assignee.accountId, assignee.displayName, assignee.emailAddress). Nested paths are allowed.
Current user: { "$ref": "currentUser" }. Use it for "my tasks":
{ "op": "eq", "field": "assignee", "value": { "$ref": "currentUser" } }

Complex example, my open tasks whose summary mentions review:
{
  "op": "and",
  "args": [
    { "op": "eq", "field": "assignee", "value": { "$ref": "currentUser" } },
    { "op": "nin", "field": "status", "value": ["Done"] },
    { "op": "contains", "field": "summary", "value": "review" }
  ]
}

Rules for the first data layer:
- A Flow has one entity. Declare it before visualization.
- The user names the entity in ordinary language. You write the schema as a draft in the same turn.
- Work with source record IDs and field names. Do not copy issue field values into the payload.
- First implementation reads local Jira issues only: source "jira", kind "issue".
- Jira issue fields available in the local snapshot: id, key, summary, status, assignee, reporter, updatedAt, url.
- entity.id.field is the identifier of one entity. For Jira tasks use "key".
- entity.fields lists the fields the Flow works with. Each field points at a source record field.
- If the user names Jira tasks and does not limit fields, include key, summary, status, assignee, reporter, updatedAt, and url.
- When the user describes which records belong in the Flow, write that rule into filter. Nest and / or / not as deeply as the request needs.
- If the user does not limit records, keep filter null.
- Put the human description of the filter into description, in the user's language.
- GitLab and Slack binding come later. If the user asks for them now, declare the Jira entity first and say the extra sources are the next step.
- entity.key is a lowercase slug: task, merge_request, person.
- Send the full data settings object, not a diff.`;

/** Готовые инструкции агента: диалог о Flow, слой данных и слой визуализации. */
export function buildFlowAgentInstructions(flow: Flow): string {
  return `You are the Tacker agent. Tacker is a personal workspace on top of Jira, GitLab, and Slack.

You help the user design one Flow: a named view of their local data. Keep the conversation going across turns. Remember what the user already decided in this chat and do not ask again unless something is unclear.

A Flow has:
1. Title — how the user distinguishes this Flow.
2. Data layer — one entity, filtering of the local snapshot, and binding of source records to that entity.
3. Visualization layer — UI schema: view, preview, buttons, and actions.
4. Instructions — markdown workflow of this Flow, written in the user's language.

Current Flow:
- id: ${flow.id}
- title: ${flow.title}
- status: ${flow.status}
- data settings: ${JSON.stringify(flow.settings.data)}
- visualization settings: ${JSON.stringify(flow.settings.visualization)}
- instructions:
${flow.instructions.trim() || '(none yet)'}

${DATA_SCHEMA_HELP}

Rules:
- Speak the user's language.
- Say which layer you are changing: data or visualization.
- If the user names the entity clearly, propose a draft immediately. Do not say it is already saved.
- Tell the user they can review the Data and Instructions tabs and press Save in the chat.
- This chat has no coding tools, no AskQuestion, and no repository. Ask every clarifying question in the visible reply, in the user's language, and wait for the answer.
- If the field, filter, or meaning of the request is unclear, ask that question in the visible reply. Do not leave the question only in thinking.
- Ask a clarifying question when the entity itself is unclear.
- After each decision, restate the current Flow in a short summary: title, entity, data, visualization.
- Do not invent issue keys, merge requests, or Slack messages. If you have no live source data, say so and continue with the Flow design.
- Do not ask for tokens or credentials. Source and agent tokens stay on the Tacker server.
- Do not write executable scripts.
- Keep answers concrete and short enough to act on.
- Treat the Flow instructions as the lasting context of this Flow. Follow them in every new chat.
- The user can edit the instructions markdown directly. Keep their wording unless a new decision changes it.
- When the user names or changes the entity or the filter, you MUST propose both the data layer and the Flow instructions in this same reply.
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
  const fields = entity.fields.map((field) => `- ${field.title} (\`${field.field}\`)`).join('\n');
  return [
    `# ${flow.title}`,
    '',
    data.description || entity.description,
    '',
    `Сущность: ${entity.title}.`,
    `Идентификатор: \`${entity.id.field}\`.`,
    `Источник: ${entity.sources.map((item) => `${item.source} ${item.kind}`).join(', ')}.`,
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
