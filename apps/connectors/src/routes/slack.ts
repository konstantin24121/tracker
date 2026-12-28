import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  ConnectionApiQuery,
  ConnectionOAuthStartQuery,
  ConnectionOperations,
  ConnectSlackTokenBody,
  SlackPageQuery,
  SlackSearchQuery,
  SlackUsersQuery,
  defaultPermissions,
  type ConnectionErrorCode,
  type SlackChannelsResponse,
  type SlackMessagesResponse,
  type SlackMyselfResponse,
  type SlackSearchResponse,
  type SlackThreadResponse,
  type SlackUsersResponse,
} from '@tacker/shared';
import { readInternalIdentity, sendError } from '@tacker/service-kit';
import type { ConnectorsConfig } from '../config.js';
import { ConnectionInvalidError } from '../connections/errors.js';
import { toConnectionDto, type ConnectionsRepository } from '../connections/repository.js';
import type { CredentialsRepository } from '../credentials/repository.js';
import {
  SlackApiError,
  fetchSlackAuth,
  fetchSlackMyself,
  fetchSlackThread,
  fetchSlackUsers,
  listSlackChannelsPage,
  listSlackMessagesPage,
  listSlackUsersPage,
  normalizeSlackBaseUrl,
  searchSlackMessagesPage,
  slackBaseUrlFromAuth,
  type SlackSession,
} from '../slack/client.js';
import {
  createOAuthState,
  createSlackAuthorizationUrl,
  exchangeSlackCode,
  type SlackOAuthConfig,
} from '../slack/oauth.js';
import { getValidSlackCredentials, toSlackSession } from '../slack/session.js';

const OAUTH_COOKIE = 'tacker_slack_oauth';
const OAUTH_COOKIE_PATH = '/api/connections/slack/oauth';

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
const ChannelParams = z.object({ id: z.string(), channelId: z.string().min(1) });
const ThreadParams = z.object({
  id: z.string(),
  channelId: z.string().min(1),
  threadTs: z.string().min(1),
});

export interface SlackRoutesDeps {
  config: ConnectorsConfig;
  connections: ConnectionsRepository;
  credentials: CredentialsRepository;
}

function sanitizeReturnTo(value: string | undefined): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) {
    return '/connections/slack';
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

export async function slackRoutes(app: FastifyInstance, deps: SlackRoutesDeps): Promise<void> {
  const { config, connections, credentials } = deps;

  const oauth: SlackOAuthConfig = {
    clientId: config.SLACK_CLIENT_ID,
    clientSecret: config.SLACK_CLIENT_SECRET,
    redirectUri: config.slackRedirectUri,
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

  app.get('/connections/slack/oauth/start', async (request, reply) => {
    const identity = requireIdentity(request, reply);
    if (!identity) return;
    const query = ConnectionOAuthStartQuery.parse(request.query);
    const returnTo = sanitizeReturnTo(query.returnTo);

    if (!config.slackOauthConfigured) {
      request.log.error('SLACK_CLIENT_ID / SLACK_CLIENT_SECRET не заданы');
      return redirectWithError(reply, returnTo, 'oauth_not_configured');
    }

    const state = createOAuthState();
    reply.setCookie(OAUTH_COOKIE, JSON.stringify({ state, userId: identity.userId, returnTo }), {
      ...baseCookie,
      path: OAUTH_COOKIE_PATH,
      maxAge: 10 * 60,
      signed: true,
    });
    return reply.redirect(createSlackAuthorizationUrl(oauth, state));
  });

  app.get('/connections/slack/oauth/callback', async (request, reply) => {
    const query = CallbackQuery.parse(request.query);
    const rawCookie = request.cookies[OAUTH_COOKIE];
    reply.clearCookie(OAUTH_COOKIE, { ...baseCookie, path: OAUTH_COOKIE_PATH });

    const unsigned = rawCookie ? request.unsignCookie(rawCookie) : null;
    const stored =
      unsigned?.valid && unsigned.value
        ? OAuthCookiePayload.safeParse(JSON.parse(unsigned.value))
        : null;
    const returnTo = stored?.success ? stored.data.returnTo : '/connections/slack';

    if (query.error) return redirectWithError(reply, returnTo, 'oauth_denied');
    if (!stored?.success || !query.code || stored.data.state !== query.state) {
      return redirectWithError(reply, returnTo, 'oauth_state_mismatch');
    }

    try {
      const tokens = await exchangeSlackCode(oauth, query.code);
      const session: SlackSession = {
        method: 'oauth',
        apiToken: tokens.accessToken,
        baseUrl: 'https://slack.com',
      };
      const auth = await fetchSlackAuth(session);
      const baseUrl = slackBaseUrlFromAuth(auth.url, session.baseUrl);
      session.baseUrl = baseUrl;
      let accountLabel: string | null = tokens.teamName;
      try {
        const myself = await fetchSlackMyself(session);
        accountLabel = myself.displayName;
      } catch (error) {
        request.log.warn({ err: error }, 'Не удалось получить профиль Slack после OAuth');
      }

      const siteName = auth.teamName ?? tokens.teamName ?? new URL(baseUrl).hostname;
      const connection = await connections.upsertSlack({
        ownerId: stored.data.userId,
        name: siteName,
        baseUrl,
        authMethod: 'oauth',
        accountLabel,
        siteName,
      });
      await credentials.save(connection._id, stored.data.userId, {
        kind: 'slack_api_token',
        apiToken: tokens.accessToken,
      });
      request.log.info(
        { userId: stored.data.userId, connectionId: connection._id.toHexString() },
        'Slack подключён',
      );
      return reply.redirect(appUrl(returnTo));
    } catch (error) {
      request.log.error({ err: error }, 'Ошибка обмена кода Slack OAuth');
      return redirectWithError(reply, returnTo, 'oauth_exchange_failed');
    }
  });

  app.post('/connections/slack/token', async (request, reply) => {
    const identity = requireIdentity(request, reply);
    if (!identity) return;

    const body = ConnectSlackTokenBody.parse(request.body);
    let baseUrl: string;
    try {
      baseUrl = normalizeSlackBaseUrl(body.baseUrl);
    } catch {
      return sendError(reply, 400, 'VALIDATION_FAILED', 'Укажите HTTPS-адрес workspace Slack');
    }

    const session: SlackSession = {
      method: 'api_token',
      apiToken: body.apiToken,
      baseUrl,
    };

    try {
      const auth = await fetchSlackAuth(session);
      baseUrl = slackBaseUrlFromAuth(auth.url, baseUrl);
      session.baseUrl = baseUrl;
      const myself = await fetchSlackMyself(session);
      const siteName = auth.teamName ?? new URL(baseUrl).hostname;
      const connection = await connections.upsertSlack({
        ownerId: identity.userId,
        name: siteName,
        baseUrl,
        authMethod: 'api_token',
        accountLabel: myself.displayName,
        siteName,
      });
      await credentials.save(connection._id, identity.userId, {
        kind: 'slack_api_token',
        apiToken: body.apiToken,
      });
      request.log.info(
        { userId: identity.userId, connectionId: connection._id.toHexString() },
        'Slack подключён по user token',
      );
      return { connection: toConnectionDto(connection), operations: ConnectionOperations.slack };
    } catch (error) {
      if (error instanceof SlackApiError && (error.status === 401 || error.status === 403)) {
        return sendError(reply, 401, 'INVALID_CREDENTIALS', 'Slack отклонил user token');
      }
      request.log.error({ err: error }, 'Ошибка подключения Slack по токену');
      return sendError(reply, 502, 'UPSTREAM_UNAVAILABLE', 'Slack временно недоступен');
    }
  });

  async function withSlackAccess(
    request: FastifyRequest,
    reply: FastifyReply,
    operationId: string,
    approved: boolean,
  ) {
    const identity = requireIdentity(request, reply);
    if (!identity) return null;
    const { id } = ConnectionParams.parse(request.params);
    const doc = await connections.findOwned(id, identity.userId);
    if (!doc || doc.kind !== 'slack') {
      sendError(reply, 404, 'NOT_FOUND', 'Подключение не найдено');
      return null;
    }
    if (doc.status !== 'active') {
      sendError(reply, 409, 'CONNECTION_INVALID', 'Подключение нужно обновить');
      return null;
    }

    const mode = doc.permissions[operationId] ?? defaultPermissions('slack')[operationId];
    if (mode === 'needs_approval' && !approved) {
      sendError(reply, 403, 'PERMISSION_REQUIRED', 'Операция требует подтверждения');
      return null;
    }

    try {
      const stored = await getValidSlackCredentials(connections, credentials, doc);
      return { doc, session: toSlackSession(doc, stored) };
    } catch (error) {
      if (error instanceof ConnectionInvalidError) {
        sendError(reply, 409, 'CONNECTION_INVALID', 'Подключение нужно обновить');
        return null;
      }
      throw error;
    }
  }

  app.get('/connections/:id/slack/myself', async (request, reply) => {
    const query = ConnectionApiQuery.parse(request.query);
    const access = await withSlackAccess(request, reply, 'slack.myself', query.approved ?? false);
    if (!access) return;
    try {
      const body: SlackMyselfResponse = await fetchSlackMyself(access.session);
      return body;
    } catch (error) {
      return handleSlackError(request, reply, connections, access.doc._id, error);
    }
  });

  app.get('/connections/:id/slack/channels', async (request, reply) => {
    const query = SlackPageQuery.parse(request.query);
    const access = await withSlackAccess(
      request,
      reply,
      'slack.listChannels',
      query.approved ?? false,
    );
    if (!access) return;
    try {
      const result = await listSlackChannelsPage(access.session, {
        nextPageToken: query.nextPageToken,
      });
      const body: SlackChannelsResponse = {
        channels: result.items,
        nextPageToken: result.nextPageToken,
        isLast: result.isLast,
      };
      return body;
    } catch (error) {
      return handleSlackError(request, reply, connections, access.doc._id, error);
    }
  });

  app.get('/connections/:id/slack/channels/:channelId/messages', async (request, reply) => {
    const query = SlackPageQuery.parse(request.query);
    const { channelId } = ChannelParams.parse(request.params);
    const access = await withSlackAccess(
      request,
      reply,
      'slack.listMessages',
      query.approved ?? false,
    );
    if (!access) return;
    try {
      const result = await listSlackMessagesPage(
        access.session,
        { id: channelId, name: null },
        {
          updatedSince: query.updatedSince,
          nextPageToken: query.nextPageToken,
        },
      );
      const body: SlackMessagesResponse = {
        messages: result.items,
        nextPageToken: result.nextPageToken,
        isLast: result.isLast,
      };
      return body;
    } catch (error) {
      return handleSlackError(request, reply, connections, access.doc._id, error);
    }
  });

  app.get(
    '/connections/:id/slack/channels/:channelId/threads/:threadTs',
    async (request, reply) => {
      const query = ConnectionApiQuery.parse(request.query);
      const { channelId, threadTs } = ThreadParams.parse(request.params);
      const access = await withSlackAccess(
        request,
        reply,
        'slack.getThread',
        query.approved ?? false,
      );
      if (!access) return;
      try {
        const body: SlackThreadResponse = {
          messages: await fetchSlackThread(access.session, { id: channelId, name: null }, threadTs),
        };
        return body;
      } catch (error) {
        return handleSlackError(request, reply, connections, access.doc._id, error);
      }
    },
  );

  app.get('/connections/:id/slack/search', async (request, reply) => {
    const query = SlackSearchQuery.parse(request.query);
    const access = await withSlackAccess(
      request,
      reply,
      'slack.searchMessages',
      query.approved ?? false,
    );
    if (!access) return;
    try {
      const result = await searchSlackMessagesPage(access.session, query.query, {
        nextPageToken: query.nextPageToken,
      });
      const body: SlackSearchResponse = {
        messages: result.items,
        nextPageToken: result.nextPageToken,
        isLast: result.isLast,
      };
      return body;
    } catch (error) {
      return handleSlackError(request, reply, connections, access.doc._id, error);
    }
  });

  app.get('/connections/:id/slack/users', async (request, reply) => {
    const query = SlackUsersQuery.parse(request.query);
    const access = await withSlackAccess(
      request,
      reply,
      'slack.listUsers',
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
        const body: SlackUsersResponse = {
          users: await fetchSlackUsers(access.session, ids),
          nextPageToken: null,
          isLast: true,
        };
        return body;
      }
      const page = await listSlackUsersPage(access.session, {
        search: query.search,
        nextPageToken: query.nextPageToken,
      });
      const body: SlackUsersResponse = {
        users: page.items,
        nextPageToken: page.nextPageToken,
        isLast: page.isLast,
      };
      return body;
    } catch (error) {
      return handleSlackError(request, reply, connections, access.doc._id, error);
    }
  });
}

async function handleSlackError(
  request: FastifyRequest,
  reply: FastifyReply,
  connections: ConnectionsRepository,
  connectionId: Parameters<ConnectionsRepository['markInvalid']>[0],
  error: unknown,
) {
  if (error instanceof SlackApiError && error.status === 401) {
    await connections.markInvalid(connectionId);
    return sendError(reply, 409, 'CONNECTION_INVALID', 'Подключение нужно обновить');
  }
  request.log.error({ err: error }, 'Ошибка запроса к Slack API');
  return sendError(reply, 502, 'UPSTREAM_UNAVAILABLE', 'Slack временно недоступен');
}
