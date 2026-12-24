import { ApiRoutes, JiraIssuesResponse } from '@tacker/shared';
import { apiRequest } from '../api/client.js';
import {
  countStoredJiraIssues,
  readJiraSyncMeta,
  upsertStoredJiraIssues,
  writeJiraSyncMeta,
  type JiraSyncMeta,
} from '../storage/localDb.js';

export const FULL_SYNC_MAX_ISSUES = 5000;

export type JiraSyncMode = 'full' | 'incremental';
export type JiraSyncStep = 'read-local' | 'fetch' | 'save' | 'write-mark';

export interface JiraSyncProgress {
  mode: JiraSyncMode;
  step: JiraSyncStep;
  since: string | null;
  page: number;
  fetched: number;
  saved: number;
}

function issuesPath(
  connectionId: string,
  options: { approved: boolean; updatedSince?: string; nextPageToken?: string },
): string {
  const params = new URLSearchParams();
  if (options.approved) params.set('approved', 'true');
  if (options.updatedSince) params.set('updatedSince', options.updatedSince);
  if (options.nextPageToken) params.set('nextPageToken', options.nextPageToken);
  const query = params.toString();
  const path = ApiRoutes.connections.jiraIssues(connectionId);
  return query ? `${path}?${query}` : path;
}

export async function syncJiraIssues(options: {
  connectionId: string;
  approved: boolean;
  onProgress: (progress: JiraSyncProgress) => void;
  onPageSaved?: () => void;
}): Promise<JiraSyncMeta> {
  const { connectionId, approved, onProgress, onPageSaved } = options;

  onProgress({
    mode: 'full',
    step: 'read-local',
    since: null,
    page: 0,
    fetched: 0,
    saved: 0,
  });

  const previous = await readJiraSyncMeta(connectionId);
  const since = previous?.syncedAt ?? null;
  const mode: JiraSyncMode = since ? 'incremental' : 'full';

  let nextPageToken: string | undefined;
  let page = 0;
  let fetched = 0;
  let saved = 0;
  let truncated = false;

  for (;;) {
    page += 1;
    onProgress({ mode, step: 'fetch', since, page, fetched, saved });
    const payload = await apiRequest(
      issuesPath(connectionId, {
        approved,
        updatedSince: since ?? undefined,
        nextPageToken,
      }),
      JiraIssuesResponse,
    );

    let issues = payload.issues;
    if (mode === 'full' && fetched + issues.length > FULL_SYNC_MAX_ISSUES) {
      issues = issues.slice(0, FULL_SYNC_MAX_ISSUES - fetched);
      truncated = true;
    }
    fetched += issues.length;

    onProgress({ mode, step: 'save', since, page, fetched, saved });
    await upsertStoredJiraIssues(connectionId, issues);
    saved += issues.length;
    onPageSaved?.();
    onProgress({ mode, step: 'save', since, page, fetched, saved });

    if (mode === 'full' && fetched >= FULL_SYNC_MAX_ISSUES) {
      truncated = truncated || !payload.isLast;
      break;
    }
    if (payload.isLast || !payload.nextPageToken) break;
    nextPageToken = payload.nextPageToken;
  }

  onProgress({ mode, step: 'write-mark', since, page, fetched, saved });
  const issueCount = await countStoredJiraIssues(connectionId);
  return writeJiraSyncMeta(connectionId, {
    syncedAt: new Date().toISOString(),
    truncated: mode === 'full' ? truncated : (previous?.truncated ?? false),
    issueCount,
  });
}
