import { z } from 'zod';
import type { JiraIssue, JiraMyselfResponse, JiraProject } from '@tacker/shared';

const MyselfPayload = z.object({
  accountId: z.string(),
  displayName: z.string(),
  emailAddress: z.string().optional(),
  timeZone: z.string().optional(),
});

const ProjectSearchPayload = z.object({
  values: z
    .array(
      z.object({
        id: z.string(),
        key: z.string(),
        name: z.string(),
      }),
    )
    .default([]),
});

const IssuePayload = z.object({
  id: z.string(),
  key: z.string(),
  fields: z
    .object({
      summary: z.string().optional(),
      status: z.object({ name: z.string() }).nullable().optional(),
      assignee: z.object({ displayName: z.string() }).nullable().optional(),
      updated: z.string().optional(),
    })
    .default({}),
});

const SearchPayload = z.object({
  issues: z.array(IssuePayload).default([]),
});

export class JiraApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

function issueUrl(baseUrl: string, key: string): string {
  return new URL(`/browse/${key}`, baseUrl).toString();
}

function toIssue(baseUrl: string, payload: z.infer<typeof IssuePayload>): JiraIssue {
  return {
    id: payload.id,
    key: payload.key,
    summary: payload.fields.summary ?? payload.key,
    status: payload.fields.status?.name ?? null,
    assignee: payload.fields.assignee?.displayName ?? null,
    updatedAt: payload.fields.updated ?? null,
    url: issueUrl(baseUrl, payload.key),
  };
}

async function jiraGet(cloudId: string, accessToken: string, path: string): Promise<unknown> {
  const response = await fetch(`https://api.atlassian.com/ex/jira/${cloudId}${path}`, {
    headers: { authorization: `Bearer ${accessToken}`, accept: 'application/json' },
  });
  if (!response.ok) {
    throw new JiraApiError(
      response.status,
      `Jira API ответил ${response.status}: ${await response.text()}`,
    );
  }
  return response.json();
}

export async function fetchJiraMyself(
  cloudId: string,
  accessToken: string,
): Promise<JiraMyselfResponse> {
  const payload = MyselfPayload.parse(await jiraGet(cloudId, accessToken, '/rest/api/3/myself'));
  return {
    accountId: payload.accountId,
    displayName: payload.displayName,
    emailAddress: payload.emailAddress ?? null,
    timeZone: payload.timeZone ?? null,
  };
}

export async function fetchJiraProjects(
  cloudId: string,
  accessToken: string,
): Promise<JiraProject[]> {
  const payload = ProjectSearchPayload.parse(
    await jiraGet(cloudId, accessToken, '/rest/api/3/project/search?maxResults=50'),
  );
  return payload.values.map((project) => ({
    id: project.id,
    key: project.key,
    name: project.name,
  }));
}

export async function fetchJiraIssue(
  cloudId: string,
  accessToken: string,
  baseUrl: string,
  issueKey: string,
): Promise<JiraIssue> {
  const payload = IssuePayload.parse(
    await jiraGet(
      cloudId,
      accessToken,
      `/rest/api/3/issue/${encodeURIComponent(issueKey)}?fields=summary,status,assignee,updated`,
    ),
  );
  return toIssue(baseUrl, payload);
}

export async function searchJiraIssues(
  cloudId: string,
  accessToken: string,
  baseUrl: string,
  jql: string,
): Promise<JiraIssue[]> {
  const params = new URLSearchParams({
    jql,
    maxResults: '20',
    fields: 'summary,status,assignee,updated',
  });
  const payload = SearchPayload.parse(
    await jiraGet(cloudId, accessToken, `/rest/api/3/search/jql?${params.toString()}`),
  );
  return payload.issues.map((issue) => toIssue(baseUrl, issue));
}
