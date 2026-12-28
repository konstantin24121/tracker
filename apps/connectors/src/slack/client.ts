import { z } from 'zod';
import {
  isServiceAccount,
  type SlackChannel,
  type SlackMessage,
  type SlackMyselfResponse,
  type SlackUser,
} from '@tacker/shared';

const optionalText = z.string().nullish();

const SlackOk = z.object({
  ok: z.boolean(),
  error: optionalText,
});

const ProfilePayload = z.object({
  email: optionalText,
  display_name: optionalText,
  real_name: optionalText,
  image_192: optionalText,
  image_72: optionalText,
  image_48: optionalText,
});

const UserPayload = z.object({
  id: z.string(),
  name: optionalText,
  real_name: optionalText,
  deleted: z.boolean().nullish(),
  is_bot: z.boolean().nullish(),
  is_app_user: z.boolean().nullish(),
  tz: optionalText,
  locale: optionalText,
  profile: ProfilePayload.nullish(),
});

const ChannelPayload = z.object({
  id: z.string(),
  name: optionalText,
  user: optionalText,
  is_private: z.boolean().nullish(),
  is_im: z.boolean().nullish(),
  is_mpim: z.boolean().nullish(),
  is_archived: z.boolean().nullish(),
  num_members: z.number().nullish(),
  updated: z.number().nullish(),
});

const AttachmentPayload = z.object({
  title_link: optionalText,
  from_url: optionalText,
  original_url: optionalText,
  text: optionalText,
  fallback: optionalText,
});

const MessagePayload = z.object({
  type: optionalText,
  subtype: optionalText,
  user: optionalText,
  bot_id: optionalText,
  text: optionalText,
  ts: z.string(),
  thread_ts: optionalText,
  reply_count: z.number().nullish(),
  edited: z.object({ ts: optionalText }).nullish(),
  attachments: z.array(AttachmentPayload).nullish(),
  permalink: optionalText,
  channel: z
    .union([
      z.string(),
      z.object({
        id: optionalText,
        name: optionalText,
      }),
    ])
    .nullish(),
});

const AuthTestPayload = SlackOk.extend({
  url: optionalText,
  team: optionalText,
  user: optionalText,
  user_id: optionalText,
  team_id: optionalText,
});

const UsersInfoPayload = SlackOk.extend({
  user: UserPayload.optional(),
});

const UsersListPayload = SlackOk.extend({
  members: z.array(UserPayload).nullish(),
  response_metadata: z.object({ next_cursor: optionalText }).nullish(),
});

const ConversationsListPayload = SlackOk.extend({
  channels: z.array(ChannelPayload).nullish(),
  response_metadata: z.object({ next_cursor: optionalText }).nullish(),
});

const HistoryPayload = SlackOk.extend({
  messages: z.array(MessagePayload).nullish(),
  has_more: z.boolean().nullish(),
  response_metadata: z.object({ next_cursor: optionalText }).nullish(),
});

const SearchPayload = SlackOk.extend({
  messages: z
    .object({
      matches: z.array(MessagePayload).nullish(),
      paging: z
        .object({
          page: z.number().nullish(),
          pages: z.number().nullish(),
        })
        .nullish(),
    })
    .nullish(),
});

const PAGE_SIZE = 200;
const USER_FETCH_CONCURRENCY = 4;
export const SLACK_USERS_BATCH_LIMIT = 50;
const INCREMENTAL_OVERLAP_MS = 2 * 60 * 1000;
const SKIP_SUBTYPES = new Set([
  'channel_join',
  'channel_leave',
  'channel_topic',
  'channel_purpose',
  'channel_name',
  'channel_archive',
  'channel_unarchive',
  'bot_add',
  'bot_remove',
]);

export interface SlackSession {
  method: 'api_token' | 'oauth';
  apiToken: string;
  baseUrl: string;
}

export class SlackApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export interface SlackPage<T> {
  items: T[];
  nextPageToken: string | null;
  isLast: boolean;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function slackTsToIso(ts: string | null | undefined): string | null {
  if (!ts) return null;
  const seconds = Number(ts);
  if (!Number.isFinite(seconds)) return null;
  return new Date(seconds * 1000).toISOString();
}

function unixToIso(value: number | null | undefined): string | null {
  if (value == null || !Number.isFinite(value)) return null;
  return new Date(value * 1000).toISOString();
}

function incrementalOldest(updatedSince?: string): string | undefined {
  if (!updatedSince) return undefined;
  const sinceMs = Date.parse(updatedSince);
  if (!Number.isFinite(sinceMs)) {
    throw new Error('Некорректная метка синхронизации');
  }
  return (Math.max(0, sinceMs - INCREMENTAL_OVERLAP_MS) / 1000).toFixed(6);
}

function cursorPage(nextPageToken?: string): string | undefined {
  const cursor = nextPageToken?.trim();
  return cursor || undefined;
}

function nextCursor(cursor: string | null | undefined): {
  nextPageToken: string | null;
  isLast: boolean;
} {
  const next = cursor?.trim();
  if (next) return { nextPageToken: next, isLast: false };
  return { nextPageToken: null, isLast: true };
}

function statusFromSlackError(error: string | null | undefined): number {
  if (
    error === 'invalid_auth' ||
    error === 'not_authed' ||
    error === 'token_revoked' ||
    error === 'token_expired' ||
    error === 'account_inactive'
  ) {
    return 401;
  }
  if (
    error === 'missing_scope' ||
    error === 'not_allowed_token_type' ||
    error === 'ekm_access_denied'
  ) {
    return 403;
  }
  if (error === 'channel_not_found' || error === 'user_not_found' || error === 'thread_not_found') {
    return 404;
  }
  if (error === 'ratelimited') return 429;
  return 502;
}

function profileUrl(baseUrl: string, userId: string): string {
  return `${baseUrl.replace(/\/+$/, '')}/team/${encodeURIComponent(userId)}`;
}

function channelUrl(baseUrl: string, channelId: string): string {
  return `${baseUrl.replace(/\/+$/, '')}/archives/${encodeURIComponent(channelId)}`;
}

function messageUrl(
  baseUrl: string,
  channelId: string,
  ts: string,
  threadTs?: string | null,
): string {
  const compact = ts.replace('.', '');
  const url = new URL(
    `${baseUrl.replace(/\/+$/, '')}/archives/${encodeURIComponent(channelId)}/p${compact}`,
  );
  if (threadTs && threadTs !== ts) url.searchParams.set('thread_ts', threadTs);
  return url.toString();
}

function extractLinkedUrls(
  text: string,
  attachments: z.infer<typeof AttachmentPayload>[] | null | undefined,
): string[] {
  const found = new Set<string>();
  const haystack = [
    text,
    ...(attachments ?? []).flatMap((item) => [
      item.title_link ?? '',
      item.from_url ?? '',
      item.original_url ?? '',
      item.text ?? '',
      item.fallback ?? '',
    ]),
  ].join('\n');
  const slackLink = /<(https?:\/\/[^>|]+)(?:\|[^>]*)?>/g;
  const rawLink = /https?:\/\/[^\s<>"']+/g;
  for (const match of haystack.matchAll(slackLink)) {
    if (match[1]) found.add(match[1]);
  }
  for (const match of haystack.matchAll(rawLink)) {
    found.add(match[0]!.replace(/[),.;]+$/, ''));
  }
  return [...found];
}

function toSlackUser(baseUrl: string, payload: z.infer<typeof UserPayload>): SlackUser | null {
  const username = payload.name?.trim() || payload.id;
  const displayName =
    payload.profile?.display_name?.trim() ||
    payload.profile?.real_name?.trim() ||
    payload.real_name?.trim() ||
    username;
  const accountType =
    payload.is_bot || payload.is_app_user ? 'bot' : payload.deleted ? 'deleted' : null;
  if (
    payload.deleted === true ||
    payload.is_bot === true ||
    payload.is_app_user === true ||
    isServiceAccount({ username, displayName, accountType })
  ) {
    return null;
  }
  return {
    id: payload.id,
    username,
    displayName,
    email: payload.profile?.email?.trim() || null,
    avatarUrl:
      payload.profile?.image_192?.trim() ||
      payload.profile?.image_72?.trim() ||
      payload.profile?.image_48?.trim() ||
      null,
    profileUrl: profileUrl(baseUrl, payload.id),
    timeZone: payload.tz ?? null,
    locale: payload.locale ?? null,
    active: true,
    accountType,
  };
}

function toChannel(baseUrl: string, payload: z.infer<typeof ChannelPayload>): SlackChannel | null {
  if (payload.is_archived) return null;
  const name =
    payload.name?.trim() || (payload.is_im ? payload.user?.trim() || payload.id : payload.id);
  return {
    id: payload.id,
    name,
    isPrivate: payload.is_private === true || payload.is_im === true || payload.is_mpim === true,
    isIm: payload.is_im === true,
    isMpim: payload.is_mpim === true,
    memberCount: payload.num_members ?? null,
    updatedAt: unixToIso(payload.updated ?? null),
    url: channelUrl(baseUrl, payload.id),
  };
}

function channelFromMessage(payload: z.infer<typeof MessagePayload>): {
  id: string;
  name: string | null;
} {
  if (typeof payload.channel === 'string' && payload.channel.trim()) {
    return { id: payload.channel, name: null };
  }
  if (payload.channel && typeof payload.channel === 'object') {
    return {
      id: payload.channel.id?.trim() || '',
      name: payload.channel.name?.trim() || null,
    };
  }
  return { id: '', name: null };
}

function toMessage(
  session: SlackSession,
  payload: z.infer<typeof MessagePayload>,
  channel: { id: string; name: string | null },
  users: Map<string, SlackUser>,
): SlackMessage | null {
  if (payload.subtype && SKIP_SUBTYPES.has(payload.subtype)) return null;
  const channelId = channel.id;
  if (!channelId) return null;
  const user = payload.user ? (users.get(payload.user) ?? null) : null;
  const text = payload.text?.trim() || '';
  return {
    id: `${channelId}:${payload.ts}`,
    channelId,
    channelName: channel.name,
    ts: payload.ts,
    threadTs: payload.thread_ts ?? null,
    userId: payload.user ?? null,
    user,
    text,
    replyCount: payload.reply_count ?? null,
    updatedAt: slackTsToIso(payload.edited?.ts ?? payload.ts),
    url: payload.permalink ?? messageUrl(session.baseUrl, channelId, payload.ts, payload.thread_ts),
    linkedUrls: extractLinkedUrls(text, payload.attachments),
  };
}

async function slackRequest(
  session: SlackSession,
  method: string,
  params: Record<string, string | undefined> = {},
): Promise<unknown> {
  const body = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value != null && value !== '') body.set(key, value);
  }

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const response = await fetch(`https://slack.com/api/${method}`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${session.apiToken}`,
        'content-type': 'application/x-www-form-urlencoded',
        accept: 'application/json',
      },
      body,
    });

    if (response.status === 429 && attempt < 3) {
      const retryAfter = Number(response.headers.get('retry-after'));
      await sleep(Number.isFinite(retryAfter) ? retryAfter * 1000 : 500 * 2 ** attempt);
      continue;
    }

    if (!response.ok) {
      throw new SlackApiError(
        response.status,
        `Slack API ответил ${response.status}: ${await response.text()}`,
      );
    }

    const json: unknown = await response.json();
    const parsed = SlackOk.parse(json);
    if (!parsed.ok) {
      const status = statusFromSlackError(parsed.error);
      if (status === 429 && attempt < 3) {
        await sleep(500 * 2 ** attempt);
        continue;
      }
      throw new SlackApiError(status, `Slack API: ${parsed.error ?? 'unknown_error'}`);
    }
    return json;
  }

  throw new SlackApiError(429, 'Slack API превысил лимит запросов');
}

async function mapPool<T, R>(
  items: T[],
  concurrency: number,
  mapper: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = [];
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await mapper(items[index]!);
    }
  }
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

export async function fetchSlackAuth(
  session: SlackSession,
): Promise<{ userId: string; teamName: string | null; url: string | null }> {
  const payload = AuthTestPayload.parse(await slackRequest(session, 'auth.test'));
  if (!payload.user_id) {
    throw new SlackApiError(502, 'Slack не вернул идентификатор текущего пользователя');
  }
  return {
    userId: payload.user_id,
    teamName: payload.team?.trim() || null,
    url: payload.url?.trim() || null,
  };
}

export async function fetchSlackMyself(session: SlackSession): Promise<SlackMyselfResponse> {
  const auth = await fetchSlackAuth(session);
  const user = await fetchSlackUser(session, auth.userId);
  if (!user) {
    throw new SlackApiError(502, 'Slack не вернул профиль текущего пользователя');
  }
  return user;
}

export async function fetchSlackUser(
  session: SlackSession,
  userId: string,
): Promise<SlackUser | null> {
  try {
    const payload = UsersInfoPayload.parse(
      await slackRequest(session, 'users.info', { user: userId }),
    );
    if (!payload.user) return null;
    return toSlackUser(session.baseUrl, payload.user);
  } catch (error) {
    if (error instanceof SlackApiError && (error.status === 404 || error.status === 403)) {
      return null;
    }
    throw error;
  }
}

export async function fetchSlackUsers(
  session: SlackSession,
  userIds: string[],
): Promise<SlackUser[]> {
  const unique = [...new Set(userIds.map((id) => id.trim()).filter(Boolean))].slice(
    0,
    SLACK_USERS_BATCH_LIMIT,
  );
  const users = await mapPool(unique, USER_FETCH_CONCURRENCY, (userId) =>
    fetchSlackUser(session, userId),
  );
  return users.filter((user): user is SlackUser => user !== null);
}

function userMatchesSearch(user: SlackUser, needle: string): boolean {
  return [user.displayName, user.username, user.email ?? '']
    .join(' ')
    .toLowerCase()
    .includes(needle);
}

export async function listSlackUsersPage(
  session: SlackSession,
  options: { search?: string; nextPageToken?: string } = {},
): Promise<SlackPage<SlackUser>> {
  const needle = options.search?.trim().toLowerCase();
  if (needle && !options.nextPageToken) {
    const matches: SlackUser[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 10; page += 1) {
      const payload = UsersListPayload.parse(
        await slackRequest(session, 'users.list', {
          limit: String(PAGE_SIZE),
          cursor,
        }),
      );
      for (const member of payload.members ?? []) {
        const user = toSlackUser(session.baseUrl, member);
        if (user && userMatchesSearch(user, needle)) matches.push(user);
      }
      const next = payload.response_metadata?.next_cursor?.trim();
      if (!next || matches.length >= SLACK_USERS_BATCH_LIMIT) break;
      cursor = next;
    }
    return { items: matches.slice(0, SLACK_USERS_BATCH_LIMIT), nextPageToken: null, isLast: true };
  }

  const payload = UsersListPayload.parse(
    await slackRequest(session, 'users.list', {
      limit: String(PAGE_SIZE),
      cursor: cursorPage(options.nextPageToken),
    }),
  );
  const items = (payload.members ?? [])
    .map((member) => toSlackUser(session.baseUrl, member))
    .filter((user): user is SlackUser => user !== null);
  return { items, ...nextCursor(payload.response_metadata?.next_cursor) };
}

export async function listSlackChannelsPage(
  session: SlackSession,
  options: { nextPageToken?: string } = {},
): Promise<SlackPage<SlackChannel>> {
  const payload = ConversationsListPayload.parse(
    await slackRequest(session, 'conversations.list', {
      types: 'public_channel,private_channel,mpim,im',
      exclude_archived: 'true',
      limit: String(PAGE_SIZE),
      cursor: cursorPage(options.nextPageToken),
    }),
  );
  const items = (payload.channels ?? [])
    .map((channel) => toChannel(session.baseUrl, channel))
    .filter((channel): channel is SlackChannel => channel !== null);
  return { items, ...nextCursor(payload.response_metadata?.next_cursor) };
}

async function loadUsersForMessages(
  session: SlackSession,
  messages: z.infer<typeof MessagePayload>[],
): Promise<Map<string, SlackUser>> {
  const ids = [
    ...new Set(messages.map((message) => message.user).filter((id): id is string => Boolean(id))),
  ];
  const users = await fetchSlackUsers(session, ids);
  return new Map(users.map((user) => [user.id, user]));
}

export async function listSlackMessagesPage(
  session: SlackSession,
  channel: { id: string; name: string | null },
  options: { updatedSince?: string; nextPageToken?: string } = {},
): Promise<SlackPage<SlackMessage>> {
  try {
    const payload = HistoryPayload.parse(
      await slackRequest(session, 'conversations.history', {
        channel: channel.id,
        limit: String(PAGE_SIZE),
        cursor: cursorPage(options.nextPageToken),
        oldest: incrementalOldest(options.updatedSince),
      }),
    );
    const raw = payload.messages ?? [];
    const users = await loadUsersForMessages(session, raw);
    const items = raw
      .map((message) => toMessage(session, message, channel, users))
      .filter((message): message is SlackMessage => message !== null);
    return { items, ...nextCursor(payload.response_metadata?.next_cursor) };
  } catch (error) {
    if (error instanceof SlackApiError && (error.status === 403 || error.status === 404)) {
      return { items: [], nextPageToken: null, isLast: true };
    }
    throw error;
  }
}

export async function fetchSlackThread(
  session: SlackSession,
  channel: { id: string; name: string | null },
  threadTs: string,
): Promise<SlackMessage[]> {
  const payload = HistoryPayload.parse(
    await slackRequest(session, 'conversations.replies', {
      channel: channel.id,
      ts: threadTs,
      limit: String(PAGE_SIZE),
    }),
  );
  const raw = payload.messages ?? [];
  const users = await loadUsersForMessages(session, raw);
  return raw
    .map((message) => toMessage(session, message, channel, users))
    .filter((message): message is SlackMessage => message !== null);
}

export async function searchSlackMessagesPage(
  session: SlackSession,
  query: string,
  options: { nextPageToken?: string } = {},
): Promise<SlackPage<SlackMessage>> {
  const page = options.nextPageToken ? Number(options.nextPageToken) : 1;
  if (!Number.isInteger(page) || page < 1) {
    throw new SlackApiError(400, 'Некорректный курсор поиска Slack');
  }
  const payload = SearchPayload.parse(
    await slackRequest(session, 'search.messages', {
      query,
      count: String(Math.min(PAGE_SIZE, 100)),
      page: String(page),
    }),
  );
  const raw = payload.messages?.matches ?? [];
  const users = await loadUsersForMessages(session, raw);
  const items = raw
    .map((message) => toMessage(session, message, channelFromMessage(message), users))
    .filter((message): message is SlackMessage => message !== null);
  const pages = payload.messages?.paging?.pages ?? page;
  const isLast = page >= pages;
  return {
    items,
    nextPageToken: isLast ? null : String(page + 1),
    isLast,
  };
}

export function normalizeSlackBaseUrl(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'https:') {
    throw new Error('Slack URL должен начинаться с https://');
  }
  return url.origin;
}

export function slackBaseUrlFromAuth(url: string | null, fallback: string): string {
  if (!url) return fallback;
  try {
    return normalizeSlackBaseUrl(url);
  } catch {
    return fallback;
  }
}
