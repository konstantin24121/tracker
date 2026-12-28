import type { FastifyInstance } from 'fastify';
import { UserMatches, type UserMatchProfile } from '@tacker/shared';
import { readInternalIdentity, sendError } from '@tacker/service-kit';
import type { SessionsRepository } from '../sessions/repository.js';
import type { UserMatchesRepository } from '../matches/repository.js';

export interface UserMatchesRoutesDeps {
  matches: UserMatchesRepository;
  sessions: SessionsRepository;
}

function duplicateServiceId(matches: UserMatchProfile[]): string | null {
  const seen = new Set<string>();
  for (const profile of matches) {
    for (const [kind, id] of Object.entries(profile.accounts)) {
      const key = `${kind}:${id}`;
      if (seen.has(key)) return key;
      seen.add(key);
    }
  }
  return null;
}

function duplicateEmail(matches: UserMatchProfile[]): string | null {
  const seen = new Set<string>();
  for (const profile of matches) {
    if (!profile.email) continue;
    if (seen.has(profile.email)) return profile.email;
    seen.add(profile.email);
  }
  return null;
}

export async function userMatchesRoutes(
  app: FastifyInstance,
  deps: UserMatchesRoutesDeps,
): Promise<void> {
  const { matches, sessions } = deps;

  async function requireUser(request: Parameters<typeof readInternalIdentity>[0]) {
    const identity = readInternalIdentity(request);
    if (!identity || !(await sessions.isActive(identity.sessionId))) return null;
    return identity;
  }

  app.get('/auth/user-matches', async (request, reply) => {
    const identity = await requireUser(request);
    if (!identity) return sendError(reply, 401, 'UNAUTHENTICATED', 'Требуется вход');
    const body: UserMatches = await matches.findUsers(identity.userId);
    return body;
  });

  app.put('/auth/user-matches', async (request, reply) => {
    const identity = await requireUser(request);
    if (!identity) return sendError(reply, 401, 'UNAUTHENTICATED', 'Требуется вход');
    const body = UserMatches.parse(request.body);
    const duplicate = duplicateServiceId(body.matches);
    if (duplicate) {
      return sendError(reply, 400, 'VALIDATION_FAILED', 'Один id источника уже есть в другом матче');
    }
    const email = duplicateEmail(body.matches);
    if (email) {
      return sendError(reply, 400, 'VALIDATION_FAILED', 'Один email уже есть в другом профиле');
    }
    return matches.replaceUsers(identity.userId, body.matches);
  });
}
