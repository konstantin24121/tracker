import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { CreateFlowBody, UpdateFlowBody } from '@tacker/shared';
import { readInternalIdentity, sendError } from '@tacker/service-kit';
import { toFlowDto, type FlowsRepository } from '../repository.js';

const FlowParams = z.object({ id: z.string() });

export interface FlowRoutesDeps {
  flows: FlowsRepository;
}

function requireIdentity(request: FastifyRequest, reply: FastifyReply) {
  const identity = readInternalIdentity(request);
  if (!identity) {
    sendError(reply, 401, 'UNAUTHENTICATED', 'Требуется вход');
    return null;
  }
  return identity;
}

export async function flowRoutes(app: FastifyInstance, deps: FlowRoutesDeps): Promise<void> {
  const { flows } = deps;

  app.get('/flows', async (request, reply) => {
    const identity = requireIdentity(request, reply);
    if (!identity) return;
    const docs = await flows.listByOwner(identity.userId);
    return { items: docs.map(toFlowDto) };
  });

  app.post('/flows', async (request, reply) => {
    const identity = requireIdentity(request, reply);
    if (!identity) return;
    const body = CreateFlowBody.parse(request.body);
    const doc = await flows.create({ ownerId: identity.userId, title: body.title });
    request.log.info({ userId: identity.userId, flowId: doc._id.toHexString() }, 'Flow создан');
    return { flow: toFlowDto(doc) };
  });

  app.get('/flows/:id', async (request, reply) => {
    const identity = requireIdentity(request, reply);
    if (!identity) return;
    const { id } = FlowParams.parse(request.params);
    const doc = await flows.findOwned(id, identity.userId);
    if (!doc) return sendError(reply, 404, 'NOT_FOUND', 'Flow не найден');
    return { flow: toFlowDto(doc) };
  });

  app.patch('/flows/:id', async (request, reply) => {
    const identity = requireIdentity(request, reply);
    if (!identity) return;
    const { id } = FlowParams.parse(request.params);
    const body = UpdateFlowBody.parse(request.body);
    const doc = await flows.updateOwned(id, identity.userId, body);
    if (!doc) return sendError(reply, 404, 'NOT_FOUND', 'Flow не найден');
    return { flow: toFlowDto(doc) };
  });
}
