import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  ConnectionApiQuery,
  ConnectionOperations,
  ConnectGitLabTokenBody,
  GitLabBranchesQuery,
  GitLabPageQuery,
  GitLabUsersQuery,
  defaultPermissions,
  type GitLabBranchesResponse,
  type GitLabMergeRequestResponse,
  type GitLabMergeRequestsResponse,
  type GitLabMyselfResponse,
  type GitLabPipelinesResponse,
  type GitLabProjectsResponse,
  type GitLabUsersResponse,
} from '@tacker/shared';
import { readInternalIdentity, sendError } from '@tacker/service-kit';
import { ConnectionInvalidError } from '../connections/errors.js';
import { toConnectionDto, type ConnectionsRepository } from '../connections/repository.js';
import type { CredentialsRepository } from '../credentials/repository.js';
import {
  GitLabApiError,
  fetchGitLabMergeRequest,
  fetchGitLabMyself,
  fetchGitLabUsers,
  listGitLabBranchesPage,
  listGitLabUsersPage,
  listGitLabMergeRequestsPage,
  listGitLabPipelinesPage,
  listGitLabProjectsPage,
  normalizeGitLabBaseUrl,
  type GitLabSession,
} from '../gitlab/client.js';
import { getValidGitLabCredentials, toGitLabSession } from '../gitlab/session.js';

const ConnectionParams = z.object({ id: z.string() });
const ProjectParams = z.object({ id: z.string(), projectId: z.string().min(1) });
const MergeRequestParams = z.object({
  id: z.string(),
  projectId: z.string().min(1),
  iid: z.string().min(1),
});

export interface GitLabRoutesDeps {
  connections: ConnectionsRepository;
  credentials: CredentialsRepository;
}

function requireIdentity(request: FastifyRequest, reply: FastifyReply) {
  const identity = readInternalIdentity(request);
  if (!identity) {
    sendError(reply, 401, 'UNAUTHENTICATED', 'Требуется вход');
    return null;
  }
  return identity;
}

export async function gitlabRoutes(app: FastifyInstance, deps: GitLabRoutesDeps): Promise<void> {
  const { connections, credentials } = deps;

  app.post('/connections/gitlab/token', async (request, reply) => {
    const identity = requireIdentity(request, reply);
    if (!identity) return;

    const body = ConnectGitLabTokenBody.parse(request.body);
    let baseUrl: string;
    try {
      baseUrl = normalizeGitLabBaseUrl(body.baseUrl);
    } catch {
      return sendError(reply, 400, 'VALIDATION_FAILED', 'Укажите HTTPS-адрес сайта GitLab');
    }

    const session: GitLabSession = {
      method: 'api_token',
      apiToken: body.apiToken,
      baseUrl,
    };

    try {
      const myself = await fetchGitLabMyself(session);
      const siteName = new URL(baseUrl).hostname;
      const connection = await connections.upsertGitLab({
        ownerId: identity.userId,
        name: siteName,
        baseUrl,
        authMethod: 'api_token',
        accountLabel: myself.displayName,
        siteName,
      });
      await credentials.save(connection._id, identity.userId, {
        kind: 'gitlab_api_token',
        apiToken: body.apiToken,
      });
      request.log.info(
        { userId: identity.userId, connectionId: connection._id.toHexString() },
        'GitLab подключён по personal access token',
      );
      return { connection: toConnectionDto(connection), operations: ConnectionOperations.gitlab };
    } catch (error) {
      if (error instanceof GitLabApiError && (error.status === 401 || error.status === 403)) {
        return sendError(
          reply,
          401,
          'INVALID_CREDENTIALS',
          'GitLab отклонил personal access token',
        );
      }
      if (error instanceof GitLabApiError && error.status === 404) {
        return sendError(reply, 400, 'VALIDATION_FAILED', 'Сайт GitLab не найден');
      }
      request.log.error({ err: error }, 'Ошибка подключения GitLab по токену');
      return sendError(reply, 502, 'UPSTREAM_UNAVAILABLE', 'GitLab временно недоступен');
    }
  });

  async function withGitLabAccess(
    request: FastifyRequest,
    reply: FastifyReply,
    operationId: string,
    approved: boolean,
  ) {
    const identity = requireIdentity(request, reply);
    if (!identity) return null;
    const { id } = ConnectionParams.parse(request.params);
    const doc = await connections.findOwned(id, identity.userId);
    if (!doc || doc.kind !== 'gitlab') {
      sendError(reply, 404, 'NOT_FOUND', 'Подключение не найдено');
      return null;
    }
    if (doc.status !== 'active') {
      sendError(reply, 409, 'CONNECTION_INVALID', 'Подключение нужно обновить');
      return null;
    }

    const mode = doc.permissions[operationId] ?? defaultPermissions('gitlab')[operationId];
    if (mode === 'needs_approval' && !approved) {
      sendError(reply, 403, 'PERMISSION_REQUIRED', 'Операция требует подтверждения');
      return null;
    }

    try {
      const stored = await getValidGitLabCredentials(connections, credentials, doc);
      return { doc, session: toGitLabSession(doc, stored) };
    } catch (error) {
      if (error instanceof ConnectionInvalidError) {
        sendError(reply, 409, 'CONNECTION_INVALID', 'Подключение нужно обновить');
        return null;
      }
      throw error;
    }
  }

  app.get('/connections/:id/gitlab/myself', async (request, reply) => {
    const query = ConnectionApiQuery.parse(request.query);
    const access = await withGitLabAccess(request, reply, 'gitlab.myself', query.approved ?? false);
    if (!access) return;
    try {
      const body: GitLabMyselfResponse = await fetchGitLabMyself(access.session);
      return body;
    } catch (error) {
      return handleGitLabError(request, reply, connections, access.doc._id, error);
    }
  });

  app.get('/connections/:id/gitlab/projects', async (request, reply) => {
    const query = GitLabPageQuery.parse(request.query);
    const access = await withGitLabAccess(
      request,
      reply,
      'gitlab.listProjects',
      query.approved ?? false,
    );
    if (!access) return;
    try {
      const result = await listGitLabProjectsPage(access.session, {
        updatedSince: query.updatedSince,
        nextPageToken: query.nextPageToken,
      });
      const body: GitLabProjectsResponse = {
        projects: result.items,
        nextPageToken: result.nextPageToken,
        isLast: result.isLast,
      };
      return body;
    } catch (error) {
      return handleGitLabError(request, reply, connections, access.doc._id, error);
    }
  });

  app.get('/connections/:id/gitlab/projects/:projectId/branches', async (request, reply) => {
    const query = GitLabBranchesQuery.parse(request.query);
    const { projectId } = ProjectParams.parse(request.params);
    const access = await withGitLabAccess(
      request,
      reply,
      'gitlab.listBranches',
      query.approved ?? false,
    );
    if (!access) return;
    try {
      const result = await listGitLabBranchesPage(access.session, projectId, {
        nextPageToken: query.nextPageToken,
      });
      const body: GitLabBranchesResponse = {
        branches: result.items,
        nextPageToken: result.nextPageToken,
        isLast: result.isLast,
      };
      return body;
    } catch (error) {
      return handleGitLabError(request, reply, connections, access.doc._id, error);
    }
  });

  app.get('/connections/:id/gitlab/merge-requests', async (request, reply) => {
    const query = GitLabPageQuery.parse(request.query);
    const access = await withGitLabAccess(
      request,
      reply,
      'gitlab.listMergeRequests',
      query.approved ?? false,
    );
    if (!access) return;
    try {
      const result = await listGitLabMergeRequestsPage(access.session, {
        updatedSince: query.updatedSince,
        nextPageToken: query.nextPageToken,
      });
      const body: GitLabMergeRequestsResponse = {
        mergeRequests: result.items,
        nextPageToken: result.nextPageToken,
        isLast: result.isLast,
      };
      return body;
    } catch (error) {
      return handleGitLabError(request, reply, connections, access.doc._id, error);
    }
  });

  app.get(
    '/connections/:id/gitlab/projects/:projectId/merge-requests/:iid',
    async (request, reply) => {
      const query = ConnectionApiQuery.parse(request.query);
      const { projectId, iid } = MergeRequestParams.parse(request.params);
      const access = await withGitLabAccess(
        request,
        reply,
        'gitlab.getMergeRequest',
        query.approved ?? false,
      );
      if (!access) return;
      try {
        const body: GitLabMergeRequestResponse = {
          mergeRequest: await fetchGitLabMergeRequest(access.session, projectId, iid),
        };
        return body;
      } catch (error) {
        return handleGitLabError(request, reply, connections, access.doc._id, error);
      }
    },
  );

  app.get('/connections/:id/gitlab/projects/:projectId/pipelines', async (request, reply) => {
    const query = GitLabPageQuery.parse(request.query);
    const { projectId } = ProjectParams.parse(request.params);
    const access = await withGitLabAccess(
      request,
      reply,
      'gitlab.listPipelines',
      query.approved ?? false,
    );
    if (!access) return;
    try {
      const result = await listGitLabPipelinesPage(access.session, projectId, {
        updatedSince: query.updatedSince,
        nextPageToken: query.nextPageToken,
      });
      const body: GitLabPipelinesResponse = {
        pipelines: result.items,
        nextPageToken: result.nextPageToken,
        isLast: result.isLast,
      };
      return body;
    } catch (error) {
      return handleGitLabError(request, reply, connections, access.doc._id, error);
    }
  });

  app.get('/connections/:id/gitlab/users', async (request, reply) => {
    const query = GitLabUsersQuery.parse(request.query);
    const access = await withGitLabAccess(
      request,
      reply,
      'gitlab.listUsers',
      query.approved ?? false,
    );
    if (!access) return;
    try {
      if (query.ids) {
        const ids = query.ids
          .split(',')
          .map((value) => value.trim())
          .filter(Boolean);
        if (ids.length === 0) {
          return sendError(reply, 400, 'VALIDATION_FAILED', 'Нужен хотя бы один id пользователя');
        }
        const body: GitLabUsersResponse = {
          users: await fetchGitLabUsers(access.session, ids),
          nextPageToken: null,
          isLast: true,
        };
        return body;
      }
      const page = await listGitLabUsersPage(access.session, {
        search: query.search,
        nextPageToken: query.nextPageToken,
      });
      const body: GitLabUsersResponse = {
        users: page.items,
        nextPageToken: page.nextPageToken,
        isLast: page.isLast,
      };
      return body;
    } catch (error) {
      return handleGitLabError(request, reply, connections, access.doc._id, error);
    }
  });
}

async function handleGitLabError(
  request: FastifyRequest,
  reply: FastifyReply,
  connections: ConnectionsRepository,
  connectionId: Parameters<ConnectionsRepository['markInvalid']>[0],
  error: unknown,
) {
  if (error instanceof GitLabApiError && (error.status === 401 || error.status === 403)) {
    await connections.markInvalid(connectionId);
    return sendError(reply, 409, 'CONNECTION_INVALID', 'Подключение нужно обновить');
  }
  request.log.error({ err: error }, 'Ошибка запроса к GitLab API');
  return sendError(reply, 502, 'UPSTREAM_UNAVAILABLE', 'GitLab временно недоступен');
}
