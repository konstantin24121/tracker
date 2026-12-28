import {
  ApiRoutes,
  SlackChannelsResponse,
  SlackMessagesResponse,
  SlackMyselfResponse,
  SlackUsersResponse,
  type SlackChannel,
  type SlackMessage,
} from '@tacker/shared';
import { apiRequest } from '../api/client.js';
import {
  countStoredSlackChannels,
  countStoredSlackMessages,
  readSlackSyncMeta,
  readStoredSlackChannels,
  readStoredSlackMessages,
  readStoredSourceUsers,
  slackUserToSourceUser,
  upsertStoredSlackChannels,
  upsertStoredSlackMessages,
  upsertStoredSourceUsers,
  writeSlackSyncMeta,
  type SlackSyncMeta,
} from '../storage/localDb.js';

export const FULL_SYNC_MAX_CHANNELS = 200;
export const FULL_SYNC_MAX_MESSAGES = 5000;
const USER_BATCH_SIZE = 50;

export type SlackSyncMode = 'full' | 'incremental';
export type SlackSyncStep = 'read-local' | 'channels' | 'messages' | 'people' | 'write-mark';

export interface SlackSyncStepStats {
  page: number;
  fetched: number;
  saved: number;
}

export interface SlackSyncProgress {
  mode: SlackSyncMode;
  step: SlackSyncStep;
  since: string | null;
  page: number;
  fetched: number;
  saved: number;
  peopleFetched: number;
  peopleTotal: number;
  stepStats: Partial<Record<SlackSyncStep, SlackSyncStepStats>>;
}

function withQuery(
  path: string,
  options: { approved: boolean; updatedSince?: string; nextPageToken?: string },
): string {
  const params = new URLSearchParams();
  if (options.approved) params.set('approved', 'true');
  if (options.updatedSince) params.set('updatedSince', options.updatedSince);
  if (options.nextPageToken) params.set('nextPageToken', options.nextPageToken);
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}

function usersPath(connectionId: string, ids: string[], approved: boolean): string {
  const params = new URLSearchParams();
  if (approved) params.set('approved', 'true');
  params.set('ids', ids.join(','));
  return `${ApiRoutes.connections.slackUsers(connectionId)}?${params.toString()}`;
}

function collectUserIds(messages: SlackMessage[]): string[] {
  const ids = new Set<string>();
  for (const message of messages) {
    if (message.userId) ids.add(message.userId);
    if (message.user?.id) ids.add(message.user.id);
  }
  return [...ids];
}

async function paginate<T>(options: {
  mode: SlackSyncMode;
  maxItems: number;
  fetchPage: (nextPageToken?: string) => Promise<{
    items: T[];
    nextPageToken: string | null;
    isLast: boolean;
  }>;
  save: (items: T[]) => Promise<void>;
  onPage: (page: number, fetched: number, saved: number) => void;
}): Promise<{ items: T[]; fetched: number; saved: number; truncated: boolean; page: number }> {
  let nextPageToken: string | undefined;
  let page = 0;
  let fetched = 0;
  let saved = 0;
  let truncated = false;
  const items: T[] = [];

  for (;;) {
    page += 1;
    options.onPage(page, fetched, saved);
    const payload = await options.fetchPage(nextPageToken);
    let batch = payload.items;
    if (options.mode === 'full' && fetched + batch.length > options.maxItems) {
      batch = batch.slice(0, options.maxItems - fetched);
      truncated = true;
    }
    fetched += batch.length;
    items.push(...batch);
    await options.save(batch);
    saved += batch.length;
    options.onPage(page, fetched, saved);

    if (options.mode === 'full' && fetched >= options.maxItems) {
      truncated = truncated || !payload.isLast;
      break;
    }
    if (payload.isLast || !payload.nextPageToken) break;
    nextPageToken = payload.nextPageToken;
  }

  return { items, fetched, saved, truncated, page };
}

async function syncSlackPeople(options: {
  connectionId: string;
  approved: boolean;
  mode: SlackSyncMode;
  fetchedMessages: SlackMessage[];
  onProgress: (progress: Pick<SlackSyncProgress, 'peopleFetched' | 'peopleTotal'>) => void;
}): Promise<void> {
  const { connectionId, approved, mode, fetchedMessages, onProgress } = options;
  const storedUsers = await readStoredSourceUsers(connectionId);
  const seedMessages =
    mode === 'full' || storedUsers.length === 0
      ? await readStoredSlackMessages(connectionId)
      : fetchedMessages;

  const seedUsers = seedMessages
    .map((message) => message.user)
    .filter((user): user is NonNullable<typeof user> => Boolean(user));
  await upsertStoredSourceUsers(seedUsers.map((user) => slackUserToSourceUser(connectionId, user)));

  let myselfId: string | null = null;
  try {
    const myself = await apiRequest(
      `${ApiRoutes.connections.slackMyself(connectionId)}${approved ? '?approved=true' : ''}`,
      SlackMyselfResponse,
    );
    myselfId = myself.id;
    await upsertStoredSourceUsers([slackUserToSourceUser(connectionId, myself)]);
  } catch {
    myselfId = null;
  }

  const ids = [...new Set([...collectUserIds(seedMessages), ...(myselfId ? [myselfId] : [])])];
  onProgress({ peopleFetched: 0, peopleTotal: ids.length });

  let peopleFetched = 0;
  for (let offset = 0; offset < ids.length; offset += USER_BATCH_SIZE) {
    const batch = ids.slice(offset, offset + USER_BATCH_SIZE);
    const payload = await apiRequest(usersPath(connectionId, batch, approved), SlackUsersResponse);
    await upsertStoredSourceUsers(
      payload.users.map((user) => slackUserToSourceUser(connectionId, user)),
    );
    peopleFetched += batch.length;
    onProgress({ peopleFetched, peopleTotal: ids.length });
  }
}

export async function syncSlack(options: {
  connectionId: string;
  approved: boolean;
  onProgress: (progress: SlackSyncProgress) => void;
  onPageSaved?: () => void;
}): Promise<SlackSyncMeta> {
  const { connectionId, approved, onProgress, onPageSaved } = options;
  const stepStats: SlackSyncProgress['stepStats'] = {};

  const emit = (progress: Omit<SlackSyncProgress, 'stepStats'>) => {
    if (progress.step === 'channels' || progress.step === 'messages') {
      stepStats[progress.step] = {
        page: progress.page,
        fetched: progress.fetched,
        saved: progress.saved,
      };
    }
    onProgress({ ...progress, stepStats: { ...stepStats } });
  };

  emit({
    mode: 'full',
    step: 'read-local',
    since: null,
    page: 0,
    fetched: 0,
    saved: 0,
    peopleFetched: 0,
    peopleTotal: 0,
  });

  const previous = await readSlackSyncMeta(connectionId);
  const since = previous?.syncedAt ?? null;
  const mode: SlackSyncMode = since ? 'incremental' : 'full';
  let truncated = false;

  const channels = await paginate({
    mode: 'full',
    maxItems: FULL_SYNC_MAX_CHANNELS,
    fetchPage: async (nextPageToken) => {
      const payload = await apiRequest(
        withQuery(ApiRoutes.connections.slackChannels(connectionId), {
          approved,
          nextPageToken,
        }),
        SlackChannelsResponse,
      );
      return {
        items: payload.channels,
        nextPageToken: payload.nextPageToken,
        isLast: payload.isLast,
      };
    },
    save: async (items) => {
      await upsertStoredSlackChannels(connectionId, items);
      onPageSaved?.();
    },
    onPage: (page, fetched, saved) => {
      emit({
        mode,
        step: 'channels',
        since,
        page,
        fetched,
        saved,
        peopleFetched: 0,
        peopleTotal: 0,
      });
    },
  });
  truncated = truncated || channels.truncated;

  const storedChannels = await readStoredSlackChannels(connectionId);
  const scanChannels: SlackChannel[] = storedChannels.length > 0 ? storedChannels : channels.items;

  let messageFetched = 0;
  let messageSaved = 0;
  const fetchedMessages: SlackMessage[] = [];
  for (const [index, channel] of scanChannels.entries()) {
    const result = await paginate({
      mode,
      maxItems: FULL_SYNC_MAX_MESSAGES - messageFetched,
      fetchPage: async (nextPageToken) => {
        const payload = await apiRequest(
          withQuery(ApiRoutes.connections.slackMessages(connectionId, channel.id), {
            approved,
            updatedSince: since ?? undefined,
            nextPageToken,
          }),
          SlackMessagesResponse,
        );
        return {
          items: payload.messages.map((message) => ({
            ...message,
            channelName: message.channelName ?? channel.name,
          })),
          nextPageToken: payload.nextPageToken,
          isLast: payload.isLast,
        };
      },
      save: async (items) => {
        await upsertStoredSlackMessages(connectionId, items);
        onPageSaved?.();
      },
      onPage: (_page, fetched, saved) => {
        emit({
          mode,
          step: 'messages',
          since,
          page: index + 1,
          fetched: messageFetched + fetched,
          saved: messageSaved + saved,
          peopleFetched: 0,
          peopleTotal: 0,
        });
      },
    });
    messageFetched += result.fetched;
    messageSaved += result.saved;
    fetchedMessages.push(...result.items);
    truncated = truncated || result.truncated;
    if (messageFetched >= FULL_SYNC_MAX_MESSAGES) break;
  }

  emit({
    mode,
    step: 'people',
    since,
    page: scanChannels.length,
    fetched: messageFetched,
    saved: messageSaved,
    peopleFetched: 0,
    peopleTotal: 0,
  });
  let peopleFetched = 0;
  let peopleTotal = 0;
  await syncSlackPeople({
    connectionId,
    approved,
    mode,
    fetchedMessages,
    onProgress: (peopleProgress) => {
      peopleFetched = peopleProgress.peopleFetched;
      peopleTotal = peopleProgress.peopleTotal;
      emit({
        mode,
        step: 'people',
        since,
        page: scanChannels.length,
        fetched: messageFetched,
        saved: messageSaved,
        peopleFetched,
        peopleTotal,
      });
      onPageSaved?.();
    },
  });

  emit({
    mode,
    step: 'write-mark',
    since,
    page: scanChannels.length,
    fetched: messageFetched,
    saved: messageSaved,
    peopleFetched,
    peopleTotal,
  });

  return writeSlackSyncMeta(connectionId, {
    syncedAt: new Date().toISOString(),
    truncated: mode === 'full' ? truncated : (previous?.truncated ?? truncated),
    channelCount: await countStoredSlackChannels(connectionId),
    messageCount: await countStoredSlackMessages(connectionId),
  });
}
