import {
  ApiRoutes,
  GitLabBranchesResponse,
  GitLabMergeRequestsResponse,
  GitLabMyselfResponse,
  GitLabPipelinesResponse,
  GitLabProjectsResponse,
  GitLabUsersResponse,
  type GitLabMergeRequest,
} from '@tacker/shared';
import { apiRequest } from '../api/client.js';
import {
  countStoredGitLabBranches,
  countStoredGitLabMergeRequests,
  countStoredGitLabPipelines,
  countStoredGitLabProjects,
  gitlabUserToSourceUser,
  readGitLabSyncMeta,
  readStoredGitLabMergeRequests,
  readStoredGitLabProjects,
  readStoredSourceUsers,
  upsertStoredGitLabBranches,
  upsertStoredGitLabMergeRequests,
  upsertStoredGitLabPipelines,
  upsertStoredGitLabProjects,
  upsertStoredSourceUsers,
  writeGitLabSyncMeta,
  type GitLabSyncMeta,
} from '../storage/localDb.js';

export const FULL_SYNC_MAX_PROJECTS = 500;
export const FULL_SYNC_MAX_MERGE_REQUESTS = 5000;
export const FULL_SYNC_MAX_BRANCHES = 10_000;
export const FULL_SYNC_MAX_PIPELINES = 5000;
const USER_BATCH_SIZE = 50;

export type GitLabSyncMode = 'full' | 'incremental';
export type GitLabSyncStep =
  'read-local' | 'projects' | 'merge-requests' | 'branches' | 'pipelines' | 'people' | 'write-mark';

export interface GitLabSyncStepStats {
  page: number;
  fetched: number;
  saved: number;
}

export interface GitLabSyncProgress {
  mode: GitLabSyncMode;
  step: GitLabSyncStep;
  since: string | null;
  page: number;
  fetched: number;
  saved: number;
  peopleFetched: number;
  peopleTotal: number;
  stepStats: Partial<Record<GitLabSyncStep, GitLabSyncStepStats>>;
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
  return `${ApiRoutes.connections.gitlabUsers(connectionId)}?${params.toString()}`;
}

function collectUserIds(mergeRequests: GitLabMergeRequest[]): string[] {
  const ids = new Set<string>();
  for (const mergeRequest of mergeRequests) {
    if (mergeRequest.author?.id) ids.add(mergeRequest.author.id);
    for (const user of [...mergeRequest.assignees, ...mergeRequest.reviewers]) {
      ids.add(user.id);
    }
  }
  return [...ids];
}

async function paginate<T>(options: {
  mode: GitLabSyncMode;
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

async function syncGitLabPeople(options: {
  connectionId: string;
  approved: boolean;
  mode: GitLabSyncMode;
  fetchedMergeRequests: GitLabMergeRequest[];
  onProgress: (progress: Pick<GitLabSyncProgress, 'peopleFetched' | 'peopleTotal'>) => void;
}): Promise<void> {
  const { connectionId, approved, mode, fetchedMergeRequests, onProgress } = options;
  const storedUsers = await readStoredSourceUsers(connectionId);
  const seedMergeRequests =
    mode === 'full' || storedUsers.length === 0
      ? await readStoredGitLabMergeRequests(connectionId)
      : fetchedMergeRequests;

  const seedUsers = seedMergeRequests.flatMap((mergeRequest) =>
    [mergeRequest.author, ...mergeRequest.assignees, ...mergeRequest.reviewers].filter(
      (user): user is NonNullable<typeof user> => Boolean(user),
    ),
  );
  await upsertStoredSourceUsers(
    seedUsers.map((user) => gitlabUserToSourceUser(connectionId, user)),
  );

  let myselfId: string | null = null;
  try {
    const myself = await apiRequest(
      `${ApiRoutes.connections.gitlabMyself(connectionId)}${approved ? '?approved=true' : ''}`,
      GitLabMyselfResponse,
    );
    myselfId = myself.id;
    await upsertStoredSourceUsers([gitlabUserToSourceUser(connectionId, myself)]);
  } catch {
    myselfId = null;
  }

  const ids = [...new Set([...collectUserIds(seedMergeRequests), ...(myselfId ? [myselfId] : [])])];
  onProgress({ peopleFetched: 0, peopleTotal: ids.length });

  let peopleFetched = 0;
  for (let offset = 0; offset < ids.length; offset += USER_BATCH_SIZE) {
    const batch = ids.slice(offset, offset + USER_BATCH_SIZE);
    const payload = await apiRequest(usersPath(connectionId, batch, approved), GitLabUsersResponse);
    await upsertStoredSourceUsers(
      payload.users.map((user) => gitlabUserToSourceUser(connectionId, user)),
    );
    peopleFetched += batch.length;
    onProgress({ peopleFetched, peopleTotal: ids.length });
  }
}

export async function syncGitLab(options: {
  connectionId: string;
  approved: boolean;
  onProgress: (progress: GitLabSyncProgress) => void;
  onPageSaved?: () => void;
}): Promise<GitLabSyncMeta> {
  const { connectionId, approved, onProgress, onPageSaved } = options;

  const stepStats: GitLabSyncProgress['stepStats'] = {};

  const emit = (progress: Omit<GitLabSyncProgress, 'stepStats'>) => {
    if (
      progress.step === 'projects' ||
      progress.step === 'merge-requests' ||
      progress.step === 'branches' ||
      progress.step === 'pipelines'
    ) {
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

  const previous = await readGitLabSyncMeta(connectionId);
  const since = previous?.syncedAt ?? null;
  const mode: GitLabSyncMode = since ? 'incremental' : 'full';
  let truncated = false;

  const projects = await paginate({
    mode,
    maxItems: FULL_SYNC_MAX_PROJECTS,
    fetchPage: async (nextPageToken) => {
      const payload = await apiRequest(
        withQuery(ApiRoutes.connections.gitlabProjects(connectionId), {
          approved,
          updatedSince: since ?? undefined,
          nextPageToken,
        }),
        GitLabProjectsResponse,
      );
      return {
        items: payload.projects,
        nextPageToken: payload.nextPageToken,
        isLast: payload.isLast,
      };
    },
    save: async (items) => {
      await upsertStoredGitLabProjects(connectionId, items);
      onPageSaved?.();
    },
    onPage: (page, fetched, saved) => {
      emit({
        mode,
        step: 'projects',
        since,
        page,
        fetched,
        saved,
        peopleFetched: 0,
        peopleTotal: 0,
      });
    },
  });
  truncated = truncated || projects.truncated;

  const mergeRequests = await paginate({
    mode,
    maxItems: FULL_SYNC_MAX_MERGE_REQUESTS,
    fetchPage: async (nextPageToken) => {
      const payload = await apiRequest(
        withQuery(ApiRoutes.connections.gitlabMergeRequests(connectionId), {
          approved,
          updatedSince: since ?? undefined,
          nextPageToken,
        }),
        GitLabMergeRequestsResponse,
      );
      return {
        items: payload.mergeRequests,
        nextPageToken: payload.nextPageToken,
        isLast: payload.isLast,
      };
    },
    save: async (items) => {
      await upsertStoredGitLabMergeRequests(connectionId, items);
      onPageSaved?.();
    },
    onPage: (page, fetched, saved) => {
      emit({
        mode,
        step: 'merge-requests',
        since,
        page,
        fetched,
        saved,
        peopleFetched: 0,
        peopleTotal: 0,
      });
    },
  });
  truncated = truncated || mergeRequests.truncated;

  const storedProjects = await readStoredGitLabProjects(connectionId);
  const scanIds = new Set<string>();
  if (mode === 'full') {
    for (const project of storedProjects) scanIds.add(project.id);
  } else {
    for (const project of projects.items) scanIds.add(project.id);
    for (const mergeRequest of mergeRequests.items) scanIds.add(mergeRequest.projectId);
  }
  const scanProjects = storedProjects.filter((project) => scanIds.has(project.id));

  let branchFetched = 0;
  let branchSaved = 0;
  let branchPage = 0;
  for (const [index, project] of scanProjects.entries()) {
    const result = await paginate({
      mode: 'full',
      maxItems: FULL_SYNC_MAX_BRANCHES - branchFetched,
      fetchPage: async (nextPageToken) => {
        const payload = await apiRequest(
          withQuery(ApiRoutes.connections.gitlabBranches(connectionId, project.id), {
            approved,
            nextPageToken,
          }),
          GitLabBranchesResponse,
        );
        return {
          items: payload.branches,
          nextPageToken: payload.nextPageToken,
          isLast: payload.isLast,
        };
      },
      save: async (items) => {
        await upsertStoredGitLabBranches(connectionId, items);
        onPageSaved?.();
      },
      onPage: (_page, fetched, saved) => {
        branchPage = index + 1;
        emit({
          mode,
          step: 'branches',
          since,
          page: branchPage,
          fetched: branchFetched + fetched,
          saved: branchSaved + saved,
          peopleFetched: 0,
          peopleTotal: 0,
        });
      },
    });
    branchFetched += result.fetched;
    branchSaved += result.saved;
    truncated = truncated || result.truncated;
    if (branchFetched >= FULL_SYNC_MAX_BRANCHES) break;
  }

  let pipelineFetched = 0;
  let pipelineSaved = 0;
  for (const [index, project] of scanProjects.entries()) {
    const result = await paginate({
      mode,
      maxItems: FULL_SYNC_MAX_PIPELINES - pipelineFetched,
      fetchPage: async (nextPageToken) => {
        const payload = await apiRequest(
          withQuery(ApiRoutes.connections.gitlabPipelines(connectionId, project.id), {
            approved,
            updatedSince: since ?? undefined,
            nextPageToken,
          }),
          GitLabPipelinesResponse,
        );
        return {
          items: payload.pipelines,
          nextPageToken: payload.nextPageToken,
          isLast: payload.isLast,
        };
      },
      save: async (items) => {
        await upsertStoredGitLabPipelines(
          connectionId,
          items.map((pipeline) => ({
            ...pipeline,
            projectPath: pipeline.projectPath ?? project.pathWithNamespace,
          })),
        );
        onPageSaved?.();
      },
      onPage: (_page, fetched, saved) => {
        emit({
          mode,
          step: 'pipelines',
          since,
          page: index + 1,
          fetched: pipelineFetched + fetched,
          saved: pipelineSaved + saved,
          peopleFetched: 0,
          peopleTotal: 0,
        });
      },
    });
    pipelineFetched += result.fetched;
    pipelineSaved += result.saved;
    truncated = truncated || result.truncated;
    if (pipelineFetched >= FULL_SYNC_MAX_PIPELINES) break;
  }

  emit({
    mode,
    step: 'people',
    since,
    page: branchPage,
    fetched: mergeRequests.fetched,
    saved: mergeRequests.saved,
    peopleFetched: 0,
    peopleTotal: 0,
  });
  let peopleFetched = 0;
  let peopleTotal = 0;
  await syncGitLabPeople({
    connectionId,
    approved,
    mode,
    fetchedMergeRequests: mergeRequests.items,
    onProgress: (peopleProgress) => {
      peopleFetched = peopleProgress.peopleFetched;
      peopleTotal = peopleProgress.peopleTotal;
      emit({
        mode,
        step: 'people',
        since,
        page: branchPage,
        fetched: mergeRequests.fetched,
        saved: mergeRequests.saved,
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
    page: branchPage,
    fetched: mergeRequests.fetched,
    saved: mergeRequests.saved,
    peopleFetched,
    peopleTotal,
  });

  return writeGitLabSyncMeta(connectionId, {
    syncedAt: new Date().toISOString(),
    truncated: mode === 'full' ? truncated : (previous?.truncated ?? truncated),
    projectCount: await countStoredGitLabProjects(connectionId),
    branchCount: await countStoredGitLabBranches(connectionId),
    mergeRequestCount: await countStoredGitLabMergeRequests(connectionId),
    pipelineCount: await countStoredGitLabPipelines(connectionId),
  });
}
