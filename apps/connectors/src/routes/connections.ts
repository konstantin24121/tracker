import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  ConnectionApiQuery,
  ConnectionOAuthStartQuery,
  ConnectionOperations,
  ConnectJiraTokenBody,
  JiraIssuesQuery,
  JiraSearchQuery,
  JiraUsersQuery,
  UpdateConnectionPermissionsBody,
  defaultPermissions,
  type ConnectionErrorCode,
  type ConnectionPermissionMode,
  type ConnectionsCatalogResponse,
  type JiraIssueResponse,
  type JiraIssuesResponse,
  type JiraMyselfResponse,
  type JiraProjectsResponse,
  type JiraSearchResponse,
  type JiraUsersResponse,
} from '@tacker/shared';
import { readInternalIdentity, sendError } from '@tacker/service-kit';
import type { ConnectorsConfig } from '../config.js';
import { toConnectionDto, type ConnectionsRepository } from '../connections/repository.js';
import type { CredentialsRepository } from '../credentials/repository.js';
import {
  JiraApiError,
  fetchJiraIssue,
  fetchJiraMyself,
  fetchJiraProjects,
  fetchJiraServerInfo,
  fetchJiraUsers,
  listJiraIssuesPage,
  listJiraUsersPage,
  searchJiraUsers,
  normalizeJiraBaseUrl,
  searchJiraIssues,
  type JiraSession,
} from '../jira/client.js';
import {
  createJiraAuthorizationUrl,
  createOAuthState,
  exchangeJiraCode,
  listAccessibleSites,
  type JiraOAuthConfig,
} from '../jira/oauth.js';
import { ConnectionInvalidError, getValidJiraCredentials, toJiraSession } from '../jira/session.js';

const OAUTH_COOKIE = 'tacker_jira_oauth';
const OAUTH_COOKIE_PATH = '/api/connections/jira/oauth';

const OAuthCookiePayload = z.object({
  state: z.string(),
  userId: z.string(),
  returnTo: z.string(),
});

const CallbackQuery = z.object({
  code: z.string().optional(),
  state: z.string().optional(),
  error: z.string().optional(),
});

const ConnectionParams = z.object({ id: z.string() });
const IssueParams = z.object({ id: z.string(), issueKey: z.string().min(1) });

export interface ConnectionRoutesDeps {
  config: ConnectorsConfig;
  connections: ConnectionsRepository;
  credentials: CredentialsRepository;
}

function sanitizeReturnTo(value: string | undefined): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) {
    return '/connections/jira';
  }
  return value;
}

function requireIdentity(request: FastifyRequest, reply: FastifyReply) {
  const identity = readInternalIdentity(request);
  if (!identity) {
    sendError(reply, 401, 'UNAUTHENTICATED', 'Требуется вход');
    return null;
  }
  return identity;
}

export async function connectionRoutes(
  app: FastifyInstance,
  deps: ConnectionRoutesDeps,
): Promise<void> {
  const { config, connections, credentials } = deps;

  const oauth: JiraOAuthConfig = {
    clientId: config.ATLASSIAN_CLIENT_ID,
    clientSecret: config.ATLASSIAN_CLIENT_SECRET,
    redirectUri: config.jiraRedirectUri,
  };

  const baseCookie = {
    httpOnly: true,
    secure: config.secureCookies,
    sameSite: 'lax' as const,
  };

  const appUrl = (path: string) => new URL(path, config.publicUrl).toString();

  const redirectWithError = (reply: FastifyReply, returnTo: string, code: ConnectionErrorCode) => {
    const url = new URL(returnTo, config.publicUrl);
    url.searchParams.set('connectionError', code);
    return reply.redirect(url.toString());
  };

  app.get('/connections', async (request, reply) => {
    const identity = requireIdentity(request, reply);
    if (!identity) return;

    const owned = await connections.listByOwner(identity.userId);
    const byKind = new Map(owned.map((doc) => [doc.kind, doc]));
    const body: ConnectionsCatalogResponse = {
      items: (['jira', 'gitlab', 'slack'] as const).map((kind) => {
        const doc = byKind.get(kind);
        return {
          kind,
          oauthConfigured:
            kind === 'jira'
              ? config.jiraOauthConfigured
              : kind === 'slack'
                ? config.slackOauthConfigured
                : false,
          tokenAuthSupported: kind === 'jira' || kind === 'gitlab' || kind === 'slack',
          operations: ConnectionOperations[kind],
          connection: doc ? toConnectionDto(doc) : null,
        };
      }),
    };
    return body;
  });

  app.get('/connections/jira/oauth/start', async (request, reply) => {
    const identity = requireIdentity(request, reply);
    if (!identity) return;
    const query = ConnectionOAuthStartQuery.parse(request.query);
    const returnTo = sanitizeReturnTo(query.returnTo);

    if (!config.jiraOauthConfigured) {
      request.log.error('ATLASSIAN_CLIENT_ID / ATLASSIAN_CLIENT_SECRET не заданы');
      return redirectWithError(reply, returnTo, 'oauth_not_configured');
    }

    const state = createOAuthState();
    reply.setCookie(OAUTH_COOKIE, JSON.stringify({ state, userId: identity.userId, returnTo }), {
      ...baseCookie,
      path: OAUTH_COOKIE_PATH,
      maxAge: 10 * 60,
      signed: true,
    });
    return reply.redirect(createJiraAuthorizationUrl(oauth, state));
  });

  app.get('/connections/jira/oauth/callback', async (request, reply) => {
    const query = CallbackQuery.parse(request.query);
    const rawCookie = request.cookies[OAUTH_COOKIE];
    reply.clearCookie(OAUTH_COOKIE, { ...baseCookie, path: OAUTH_COOKIE_PATH });

    const unsigned = rawCookie ? request.unsignCookie(rawCookie) : null;
    const stored =
      unsigned?.valid && unsigned.value
        ? OAuthCookiePayload.safeParse(JSON.parse(unsigned.value))
        : null;
    const returnTo = stored?.success ? stored.data.returnTo : '/connections/jira';

    if (query.error) return redirectWithError(reply, returnTo, 'oauth_denied');
    if (!stored?.success || !query.code || stored.data.state !== query.state) {
      return redirectWithError(reply, returnTo, 'oauth_state_mismatch');
    }

    try {
      const tokens = await exchangeJiraCode(oauth, query.code);
      const sites = await listAccessibleSites(tokens.accessToken);
      const site = sites[0];
      if (!site) return redirectWithError(reply, returnTo, 'oauth_no_site');

      const session: JiraSession = {
        method: 'oauth',
        cloudId: site.id,
        accessToken: tokens.accessToken,
        baseUrl: site.url,
      };

      let accountLabel: string | null = null;
      try {
        const myself = await fetchJiraMyself(session);
        accountLabel = myself.displayName;
      } catch (error) {
        request.log.warn({ err: error }, 'Не удалось получить профиль Jira после OAuth');
      }

      const connection = await connections.upsertJira({
        ownerId: stored.data.userId,
        name: site.name,
        baseUrl: site.url,
        authMethod: 'oauth',
        accountLabel,
        siteName: site.name,
        cloudId: site.id,
      });
      await credentials.save(connection._id, stored.data.userId, { kind: 'oauth', ...tokens });
      request.log.info(
        { userId: stored.data.userId, connectionId: connection._id.toHexString() },
        'Jira подключена',
      );
      return reply.redirect(appUrl(returnTo));
    } catch (error) {
      request.log.error({ err: error }, 'Ошибка обмена кода Jira OAuth');
      return redirectWithError(reply, returnTo, 'oauth_exchange_failed');
    }
  });

  app.post('/connections/jira/token', async (request, reply) => {
    const identity = requireIdentity(request, reply);
    if (!identity) return;

    const body = ConnectJiraTokenBody.parse(request.body);
    let baseUrl: string;
    try {
      baseUrl = normalizeJiraBaseUrl(body.baseUrl);
    } catch {
      return sendError(reply, 400, 'VALIDATION_FAILED', 'Укажите HTTPS-адрес сайта Jira');
    }

    const session: JiraSession = {
      method: 'api_token',
      email: body.email,
      apiToken: body.apiToken,
      baseUrl,
    };

    try {
      const myself = await fetchJiraMyself(session);
      let siteName = new URL(baseUrl).hostname;
      try {
        const info = await fetchJiraServerInfo(session);
        siteName = info.serverTitle ?? siteName;
        if (info.baseUrl) baseUrl = normalizeJiraBaseUrl(info.baseUrl);
      } catch (error) {
        request.log.warn({ err: error }, 'Не удалось получить serverInfo Jira');
      }

      const connection = await connections.upsertJira({
        ownerId: identity.userId,
        name: siteName,
        baseUrl,
        authMethod: 'api_token',
        accountLabel: myself.displayName,
        siteName,
        cloudId: null,
      });
      await credentials.save(connection._id, identity.userId, {
        kind: 'api_token',
        email: body.email,
        apiToken: body.apiToken,
      });
      request.log.info(
        { userId: identity.userId, connectionId: connection._id.toHexString() },
        'Jira подключена по API-токену',
      );
      return { connection: toConnectionDto(connection), operations: ConnectionOperations.jira };
    } catch (error) {
      if (error instanceof JiraApiError && (error.status === 401 || error.status === 403)) {
        return sendError(reply, 401, 'INVALID_CREDENTIALS', 'Jira отклонила email или API-токен');
      }
      if (error instanceof JiraApiError && error.status === 404) {
        return sendError(reply, 400, 'VALIDATION_FAILED', 'Сайт Jira не найден');
      }
      request.log.error({ err: error }, 'Ошибка подключения Jira по API-токену');
      return sendError(reply, 502, 'UPSTREAM_UNAVAILABLE', 'Jira временно недоступна');
    }
  });

  app.get('/connections/:id', async (request, reply) => {
    const identity = requireIdentity(request, reply);
    if (!identity) return;
    const { id } = ConnectionParams.parse(request.params);
    const doc = await connections.findOwned(id, identity.userId);
    if (!doc) return sendError(reply, 404, 'NOT_FOUND', 'Подключение не найдено');
    return { connection: toConnectionDto(doc), operations: ConnectionOperations[doc.kind] };
  });

  app.patch('/connections/:id/permissions', async (request, reply) => {
    const identity = requireIdentity(request, reply);
    if (!identity) return;
    const { id } = ConnectionParams.parse(request.params);
    const body = UpdateConnectionPermissionsBody.parse(request.body);
    const doc = await connections.findOwned(id, identity.userId);
    if (!doc) return sendError(reply, 404, 'NOT_FOUND', 'Подключение не найдено');

    const allowed = new Set(ConnectionOperations[doc.kind].map((operation) => operation.id));
    const next: Record<string, ConnectionPermissionMode> = {
      ...defaultPermissions(doc.kind),
      ...doc.permissions,
    };
    for (const [operationId, mode] of Object.entries(body.permissions)) {
      if (!allowed.has(operationId)) {
        return sendError(reply, 400, 'VALIDATION_FAILED', `Неизвестная операция ${operationId}`);
      }
      next[operationId] = mode;
    }

    const updated = await connections.updatePermissions(id, identity.userId, next);
    if (!updated) return sendError(reply, 404, 'NOT_FOUND', 'Подключение не найдено');
    return { connection: toConnectionDto(updated), operations: ConnectionOperations[updated.kind] };
  });

  app.delete('/connections/:id', async (request, reply) => {
    const identity = requireIdentity(request, reply);
    if (!identity) return;
    const { id } = ConnectionParams.parse(request.params);
    const doc = await connections.deleteOwned(id, identity.userId);
    if (!doc) return sendError(reply, 404, 'NOT_FOUND', 'Подключение не найдено');
    await credentials.deleteByConnectionId(doc._id);
    request.log.info({ connectionId: id, userId: identity.userId }, 'Подключение удалено');
    return { ok: true as const };
  });

  async function withJiraAccess(
    request: FastifyRequest,
    reply: FastifyReply,
    operationId: string,
    approved: boolean,
  ) {
    const identity = requireIdentity(request, reply);
    if (!identity) return null;
    const { id } = ConnectionParams.parse(request.params);
    const doc = await connections.findOwned(id, identity.userId);
    if (!doc || doc.kind !== 'jira') {
      sendError(reply, 404, 'NOT_FOUND', 'Подключение не найдено');
      return null;
    }
    if (doc.status !== 'active') {
      sendError(reply, 409, 'CONNECTION_INVALID', 'Подключение нужно обновить');
      return null;
    }

    const mode = doc.permissions[operationId] ?? defaultPermissions('jira')[operationId];
    if (mode === 'needs_approval' && !approved) {
      sendError(reply, 403, 'PERMISSION_REQUIRED', 'Операция требует подтверждения');
      return null;
    }

    try {
      const stored = await getValidJiraCredentials(config, connections, credentials, doc);
      return { doc, session: toJiraSession(doc, stored) };
    } catch (error) {
      if (error instanceof ConnectionInvalidError) {
        sendError(reply, 409, 'CONNECTION_INVALID', 'Подключение нужно обновить');
        return null;
      }
      throw error;
    }
  }

  app.get('/connections/:id/jira/myself', async (request, reply) => {
    const query = ConnectionApiQuery.parse(request.query);
    const access = await withJiraAccess(request, reply, 'jira.myself', query.approved ?? false);
    if (!access) return;
    try {
      const body: JiraMyselfResponse = await fetchJiraMyself(access.session);
      return body;
    } catch (error) {
      return handleJiraError(request, reply, connections, access.doc._id, error);
    }
  });

  app.get('/connections/:id/jira/projects', async (request, reply) => {
    const query = ConnectionApiQuery.parse(request.query);
    const access = await withJiraAccess(
      request,
      reply,
      'jira.listProjects',
      query.approved ?? false,
    );
    if (!access) return;
    try {
      const body: JiraProjectsResponse = {
        projects: await fetchJiraProjects(access.session),
      };
      return body;
    } catch (error) {
      return handleJiraError(request, reply, connections, access.doc._id, error);
    }
  });

  app.get('/connections/:id/jira/issues/:issueKey', async (request, reply) => {
    const query = ConnectionApiQuery.parse(request.query);
    const { issueKey } = IssueParams.parse(request.params);
    const access = await withJiraAccess(request, reply, 'jira.getIssue', query.approved ?? false);
    if (!access) return;
    try {
      const body: JiraIssueResponse = {
        issue: await fetchJiraIssue(access.session, issueKey),
      };
      return body;
    } catch (error) {
      return handleJiraError(request, reply, connections, access.doc._id, error);
    }
  });

  app.get('/connections/:id/jira/issues', async (request, reply) => {
    const query = JiraIssuesQuery.parse(request.query);
    const access = await withJiraAccess(request, reply, 'jira.listIssues', query.approved ?? false);
    if (!access) return;
    try {
      const result = await listJiraIssuesPage(access.session, {
        updatedSince: query.updatedSince,
        nextPageToken: query.nextPageToken,
      });
      const body: JiraIssuesResponse = result;
      return body;
    } catch (error) {
      return handleJiraError(request, reply, connections, access.doc._id, error);
    }
  });

  app.get('/connections/:id/jira/users', async (request, reply) => {
    const query = JiraUsersQuery.parse(request.query);
    const access = await withJiraAccess(request, reply, 'jira.listUsers', query.approved ?? false);
    if (!access) return;
    try {
      if (query.accountIds) {
        const accountIds = query.accountIds
          .split(',')
          .map((value) => value.trim())
          .filter(Boolean);
        if (accountIds.length === 0) {
          return sendError(reply, 400, 'VALIDATION_FAILED', 'Нужен хотя бы один accountId');
        }
        const body: JiraUsersResponse = {
          users: await fetchJiraUsers(access.session, accountIds),
          nextPageToken: null,
          isLast: true,
        };
        return body;
      }
      if (query.query) {
        const body: JiraUsersResponse = {
          users: await searchJiraUsers(access.session, query.query),
          nextPageToken: null,
          isLast: true,
        };
        return body;
      }
      const page = await listJiraUsersPage(access.session, { nextPageToken: query.nextPageToken });
      const body: JiraUsersResponse = {
        users: page.users,
        nextPageToken: page.nextPageToken,
        isLast: page.isLast,
      };
      return body;
    } catch (error) {
      return handleJiraError(request, reply, connections, access.doc._id, error);
    }
  });

  app.get('/connections/:id/jira/search', async (request, reply) => {
    const query = JiraSearchQuery.parse(request.query);
    const access = await withJiraAccess(
      request,
      reply,
      'jira.searchIssues',
      query.approved ?? false,
    );
    if (!access) return;
    try {
      const body: JiraSearchResponse = {
        issues: await searchJiraIssues(access.session, query.jql),
      };
      return body;
    } catch (error) {
      return handleJiraError(request, reply, connections, access.doc._id, error);
    }
  });
}

async function handleJiraError(
  request: FastifyRequest,
  reply: FastifyReply,
  connections: ConnectionsRepository,
  connectionId: Parameters<ConnectionsRepository['markInvalid']>[0],
  error: unknown,
) {
  if (error instanceof JiraApiError && (error.status === 401 || error.status === 403)) {
    await connections.markInvalid(connectionId);
    return sendError(reply, 409, 'CONNECTION_INVALID', 'Подключение нужно обновить');
  }
  request.log.error({ err: error }, 'Ошибка запроса к Jira API');
  return sendError(reply, 502, 'UPSTREAM_UNAVAILABLE', 'Jira временно недоступна');
}
