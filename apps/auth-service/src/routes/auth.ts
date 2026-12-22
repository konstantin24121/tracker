import type { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import { GoogleStartQuery, type AuthErrorCode, type MeResponse } from '@tacker/shared';
import {
  ACCESS_TOKEN_COOKIE,
  ACCESS_TOKEN_TTL_SECONDS,
  REFRESH_TOKEN_COOKIE,
  readInternalIdentity,
  sendError,
  signAccessToken,
} from '@tacker/service-kit';
import type { AuthConfig } from '../config.js';
import {
  EmailNotVerifiedError,
  createAuthorizationRequest,
  exchangeCodeForProfile,
  type GoogleClientConfig,
} from '../google/oauth.js';
import { REFRESH_TOKEN_TTL_MS, type SessionsRepository } from '../sessions/repository.js';
import { toUserDto, type UsersRepository } from '../users/repository.js';

const OAUTH_COOKIE = 'tacker_oauth';
const OAUTH_COOKIE_PATH = '/api/auth/google';
const REFRESH_COOKIE_PATH = '/api/auth';

const OAuthCookiePayload = z.object({
  state: z.string(),
  nonce: z.string(),
  codeVerifier: z.string(),
  returnTo: z.string(),
});

const CallbackQuery = z.object({
  code: z.string().optional(),
  state: z.string().optional(),
  error: z.string().optional(),
});

export interface AuthRoutesDeps {
  config: AuthConfig;
  users: UsersRepository;
  sessions: SessionsRepository;
}

/** Разрешаем только относительные пути внутри приложения, чтобы не получить open redirect. */
function sanitizeReturnTo(value: string | undefined): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) {
    return '/';
  }
  return value;
}

export async function authRoutes(app: FastifyInstance, deps: AuthRoutesDeps): Promise<void> {
  const { config, users, sessions } = deps;

  const google: GoogleClientConfig = {
    clientId: config.GOOGLE_CLIENT_ID,
    clientSecret: config.GOOGLE_CLIENT_SECRET,
    redirectUri: config.googleRedirectUri,
  };

  const baseCookie = {
    httpOnly: true,
    secure: config.secureCookies,
    sameSite: 'lax' as const,
  };

  const appUrl = (path: string) => new URL(path, config.publicUrl).toString();

  const redirectWithError = (reply: FastifyReply, code: AuthErrorCode) =>
    reply.redirect(appUrl(`/login?authError=${code}`));

  const setSessionCookies = (reply: FastifyReply, accessToken: string, refreshToken?: string) => {
    reply.setCookie(ACCESS_TOKEN_COOKIE, accessToken, {
      ...baseCookie,
      path: '/',
      maxAge: ACCESS_TOKEN_TTL_SECONDS,
    });
    if (refreshToken) {
      reply.setCookie(REFRESH_TOKEN_COOKIE, refreshToken, {
        ...baseCookie,
        path: REFRESH_COOKIE_PATH,
        maxAge: REFRESH_TOKEN_TTL_MS / 1000,
      });
    }
  };

  const clearSessionCookies = (reply: FastifyReply) => {
    reply.clearCookie(ACCESS_TOKEN_COOKIE, { ...baseCookie, path: '/' });
    reply.clearCookie(REFRESH_TOKEN_COOKIE, { ...baseCookie, path: REFRESH_COOKIE_PATH });
  };

  app.get('/auth/google/start', async (request, reply) => {
    if (!config.googleConfigured) {
      request.log.error('GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET не заданы');
      return redirectWithError(reply, 'oauth_not_configured');
    }
    const query = GoogleStartQuery.parse(request.query);
    const authRequest = createAuthorizationRequest(google);

    reply.setCookie(
      OAUTH_COOKIE,
      JSON.stringify({
        state: authRequest.state,
        nonce: authRequest.nonce,
        codeVerifier: authRequest.codeVerifier,
        returnTo: sanitizeReturnTo(query.returnTo),
      }),
      { ...baseCookie, path: OAUTH_COOKIE_PATH, maxAge: 10 * 60, signed: true },
    );
    return reply.redirect(authRequest.url);
  });

  app.get('/auth/google/callback', async (request, reply) => {
    const query = CallbackQuery.parse(request.query);
    const rawCookie = request.cookies[OAUTH_COOKIE];
    reply.clearCookie(OAUTH_COOKIE, { ...baseCookie, path: OAUTH_COOKIE_PATH });

    if (query.error) return redirectWithError(reply, 'oauth_denied');

    const unsigned = rawCookie ? request.unsignCookie(rawCookie) : null;
    const stored =
      unsigned?.valid && unsigned.value
        ? OAuthCookiePayload.safeParse(JSON.parse(unsigned.value))
        : null;
    if (!stored?.success || !query.code || stored.data.state !== query.state) {
      return redirectWithError(reply, 'oauth_state_mismatch');
    }

    let profile;
    try {
      profile = await exchangeCodeForProfile(google, {
        code: query.code,
        codeVerifier: stored.data.codeVerifier,
        nonce: stored.data.nonce,
      });
    } catch (error) {
      if (error instanceof EmailNotVerifiedError) {
        return redirectWithError(reply, 'email_not_verified');
      }
      request.log.error({ err: error }, 'Ошибка обмена кода Google');
      return redirectWithError(reply, 'oauth_exchange_failed');
    }

    const domain = profile.email.split('@')[1]?.toLowerCase() ?? '';
    if (config.ALLOWED_EMAIL_DOMAINS.length > 0 && !config.ALLOWED_EMAIL_DOMAINS.includes(domain)) {
      return redirectWithError(reply, 'email_domain_not_allowed');
    }

    const user = await users.upsertFromGoogle(profile);
    const { session, refreshToken } = await sessions.create(
      user._id,
      request.headers['user-agent'] ?? null,
    );
    const accessToken = await signAccessToken(
      { userId: user._id.toHexString(), sessionId: session._id.toHexString() },
      config.JWT_SECRET,
    );
    setSessionCookies(reply, accessToken, refreshToken);
    request.log.info({ userId: user._id.toHexString() }, 'Пользователь вошёл');
    return reply.redirect(appUrl(stored.data.returnTo));
  });

  app.post('/auth/refresh', async (request, reply) => {
    const refreshToken = request.cookies[REFRESH_TOKEN_COOKIE];
    const session = refreshToken ? await sessions.touchByRefreshToken(refreshToken) : null;
    if (!session) {
      clearSessionCookies(reply);
      return sendError(reply, 401, 'UNAUTHENTICATED', 'Сессия истекла');
    }
    const accessToken = await signAccessToken(
      { userId: session.userId.toHexString(), sessionId: session._id.toHexString() },
      config.JWT_SECRET,
    );
    setSessionCookies(reply, accessToken);
    return reply.status(204).send();
  });

  app.post('/auth/logout', async (request, reply) => {
    const refreshToken = request.cookies[REFRESH_TOKEN_COOKIE];
    if (refreshToken) await sessions.revokeByRefreshToken(refreshToken);
    clearSessionCookies(reply);
    return reply.status(204).send();
  });

  app.get('/auth/me', async (request, reply) => {
    const identity = readInternalIdentity(request);
    if (!identity || !(await sessions.isActive(identity.sessionId))) {
      return sendError(reply, 401, 'UNAUTHENTICATED', 'Требуется вход');
    }
    const user = await users.findById(identity.userId);
    if (!user) return sendError(reply, 401, 'UNAUTHENTICATED', 'Пользователь не найден');
    const body: MeResponse = { user: toUserDto(user) };
    return body;
  });
}
