import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  AgentChatBody,
  AgentKind,
  ConnectAgentTokenBody,
  type AgentCatalogItem,
  type AgentsCatalogResponse,
} from '@tacker/shared';
import { readInternalIdentity, sendError } from '@tacker/service-kit';
import type { AgentConfig } from '../config.js';
import {
  toAgentConnectionDto,
  type AgentConnectionsRepository,
} from '../connections/repository.js';
import type { AgentCredentialsRepository } from '../credentials/repository.js';
import {
  newMessage,
  toConversationDto,
  type ConversationsRepository,
} from '../conversations/repository.js';
import { AgentDefaultBaseUrl, AgentKinds } from '../defaults.js';
import { completeChat, defaultModel, verifyAgentToken } from '../providers/chat.js';
import { isInvalidCredentials, ProviderError } from '../providers/errors.js';
import { normalizeOpenAiBaseUrl } from '../providers/http.js';

const KindParams = z.object({ kind: AgentKind });
const ConnectionParams = z.object({ id: z.string() });

export interface AgentRoutesDeps {
  config: AgentConfig;
  connections: AgentConnectionsRepository;
  credentials: AgentCredentialsRepository;
  conversations: ConversationsRepository;
}

function requireIdentity(request: FastifyRequest, reply: FastifyReply) {
  const identity = readInternalIdentity(request);
  if (!identity) {
    sendError(reply, 401, 'UNAUTHENTICATED', 'Требуется вход');
    return null;
  }
  return identity;
}

function catalogItem(
  kind: AgentCatalogItem['kind'],
  connection: AgentCatalogItem['connection'],
): AgentCatalogItem {
  return {
    kind,
    tokenAuthSupported: true,
    defaultBaseUrl: AgentDefaultBaseUrl[kind],
    customBaseUrlSupported: kind === 'openai',
    connection,
  };
}

export async function agentRoutes(app: FastifyInstance, deps: AgentRoutesDeps): Promise<void> {
  const { config, connections, credentials, conversations } = deps;

  app.get('/agent/connections', async (request, reply) => {
    const identity = requireIdentity(request, reply);
    if (!identity) return;
    const docs = await connections.listByOwner(identity.userId);
    const byKind = new Map(docs.map((doc) => [doc.kind, toAgentConnectionDto(doc)]));
    const body: AgentsCatalogResponse = {
      items: AgentKinds.map((kind) => catalogItem(kind, byKind.get(kind) ?? null)),
    };
    return body;
  });

  app.post('/agent/connections/:kind/token', async (request, reply) => {
    const identity = requireIdentity(request, reply);
    if (!identity) return;
    const { kind } = KindParams.parse(request.params);
    const body = ConnectAgentTokenBody.parse(request.body);

    let baseUrl = AgentDefaultBaseUrl[kind];
    if (body.baseUrl) {
      if (kind !== 'openai') {
        return sendError(
          reply,
          400,
          'VALIDATION_FAILED',
          'Свой адрес API доступен только для OpenAI',
        );
      }
      try {
        baseUrl = normalizeOpenAiBaseUrl(body.baseUrl);
      } catch {
        return sendError(reply, 400, 'VALIDATION_FAILED', 'Укажите HTTPS-адрес API');
      }
    }

    try {
      const accountLabel = await verifyAgentToken(kind, baseUrl, body.apiToken);
      const connection = await connections.upsert({
        ownerId: identity.userId,
        kind,
        name: kind,
        baseUrl,
        accountLabel,
        model: body.model ?? defaultModel(kind, config),
      });
      await credentials.save(connection._id, identity.userId, { apiToken: body.apiToken });
      request.log.info(
        { userId: identity.userId, connectionId: connection._id.toHexString(), kind },
        'Агент подключён по токену',
      );
      return { connection: toAgentConnectionDto(connection) };
    } catch (error) {
      if (isInvalidCredentials(error)) {
        return sendError(reply, 401, 'INVALID_CREDENTIALS', 'Провайдер отклонил API-токен');
      }
      request.log.error({ err: error, kind }, 'Ошибка подключения агента по токену');
      return sendError(reply, 502, 'UPSTREAM_UNAVAILABLE', 'Провайдер временно недоступен');
    }
  });

  app.delete('/agent/connections/:id', async (request, reply) => {
    const identity = requireIdentity(request, reply);
    if (!identity) return;
    const { id } = ConnectionParams.parse(request.params);
    const doc = await connections.deleteOwned(id, identity.userId);
    if (!doc) return sendError(reply, 404, 'NOT_FOUND', 'Подключение агента не найдено');
    await credentials.deleteByConnectionId(doc._id);
    request.log.info({ connectionId: id, userId: identity.userId }, 'Подключение агента удалено');
    return { ok: true as const };
  });

  app.get('/agent/conversations/current', async (request, reply) => {
    const identity = requireIdentity(request, reply);
    if (!identity) return;
    const current = await conversations.findCurrent(identity.userId);
    return { conversation: current ? toConversationDto(current) : null };
  });

  app.delete('/agent/conversations/current', async (request, reply) => {
    const identity = requireIdentity(request, reply);
    if (!identity) return;
    await conversations.deleteCurrent(identity.userId);
    return { ok: true as const };
  });

  app.post('/agent/chat', async (request, reply) => {
    const identity = requireIdentity(request, reply);
    if (!identity) return;
    const body = AgentChatBody.parse(request.body);

    const owned = body.connectionId
      ? await connections.findOwned(body.connectionId, identity.userId)
      : ((await connections.listByOwner(identity.userId)).find((doc) => doc.status === 'active') ??
        null);
    if (!owned) {
      return sendError(reply, 409, 'AGENT_NOT_CONNECTED', 'Сначала подключите агента');
    }
    if (owned.status !== 'active') {
      return sendError(reply, 409, 'CONNECTION_INVALID', 'Подключение агента нужно обновить');
    }

    const stored = await credentials.read(owned._id);
    if (!stored) {
      await connections.markInvalid(owned._id);
      return sendError(reply, 409, 'CONNECTION_INVALID', 'Подключение агента нужно обновить');
    }

    let conversation = body.conversationId
      ? await conversations.findOwned(body.conversationId, identity.userId)
      : await conversations.findCurrent(identity.userId);
    if (
      !conversation ||
      conversation.connectionId !== owned._id.toHexString() ||
      conversation.kind !== owned.kind
    ) {
      conversation = await conversations.create({
        ownerId: identity.userId,
        connectionId: owned._id.toHexString(),
        kind: owned.kind,
      });
    }

    const userMessage = newMessage('user', body.content);
    const history = [
      ...conversation.messages.map((message) => ({
        id: message.id,
        role: message.role,
        content: message.content,
        createdAt: message.createdAt.toISOString(),
      })),
      {
        id: userMessage.id,
        role: userMessage.role,
        content: userMessage.content,
        createdAt: userMessage.createdAt.toISOString(),
      },
    ];

    try {
      const result = await completeChat({
        config,
        connection: owned,
        apiToken: stored.apiToken,
        history,
        latestUserMessage: body.content,
        cursorAgentId: conversation.cursorAgentId,
      });
      const assistantMessage = newMessage('assistant', result.text);
      const updated = await conversations.appendMessages(
        conversation._id,
        [userMessage, assistantMessage],
        owned.kind === 'cursor' ? result.cursorAgentId : undefined,
      );
      if (!updated) return sendError(reply, 500, 'INTERNAL', 'Не удалось сохранить диалог');
      return { conversation: toConversationDto(updated) };
    } catch (error) {
      if (isInvalidCredentials(error)) {
        await connections.markInvalid(owned._id);
        return sendError(reply, 401, 'INVALID_CREDENTIALS', 'Провайдер отклонил API-токен');
      }
      request.log.error({ err: error, kind: owned.kind }, 'Ошибка ответа агента');
      const message = error instanceof ProviderError ? error.message : 'Агент временно недоступен';
      return sendError(reply, 502, 'PROVIDER_ERROR', message);
    }
  });
}
