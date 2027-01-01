import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  AgentChatBody,
  AgentChatCancelBody,
  AgentKind,
  AgentTranscribeBody,
  ConnectAgentTokenBody,
  CreateConversationBody,
  type AgentCatalogItem,
  type AgentChatStreamEvent,
  type AgentsCatalogResponse,
  applyFlowDraft,
  isFlowDraftDirty,
  isFlowDraftEmpty,
  type FlowDraft,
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
  toChatHistory,
  toConversationDto,
  toConversationListItem,
  type ConversationsRepository,
} from '../conversations/repository.js';
import { AgentDefaultBaseUrl, AgentKinds } from '../defaults.js';
import { readOwnedFlow } from '../flows.js';
import {
  fallbackFlowInstructions,
  splitFlowAgentReply,
  visibleFlowAgentReply,
} from '../instructions.js';
import { beginChatRequest, cancelChatRequest, endChatRequest } from '../chat-abort.js';
import {
  completeChat,
  defaultModel,
  listAgentModels,
  verifyAgentToken,
} from '../providers/chat.js';
import {
  abortError,
  ChatAbortedError,
  isAbortError,
  isInvalidCredentials,
  ProviderError,
} from '../providers/errors.js';
import { normalizeOpenAiBaseUrl } from '../providers/http.js';
import { transcribeClaude } from '../providers/claude.js';
import { resolveOpenAiTranscribeModel, transcribeOpenAi } from '../providers/openai.js';

const KindParams = z.object({ kind: AgentKind });
const ConnectionParams = z.object({ id: z.string() });
const ConversationParams = z.object({ id: z.string() });
const FlowQuery = z.object({ flowId: z.string().min(1) });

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

  app.get('/agent/connections/:id/models', async (request, reply) => {
    const identity = requireIdentity(request, reply);
    if (!identity) return;
    const { id } = ConnectionParams.parse(request.params);
    const owned = await connections.findOwned(id, identity.userId);
    if (!owned) return sendError(reply, 404, 'NOT_FOUND', 'Подключение агента не найдено');
    if (owned.status !== 'active') {
      return sendError(reply, 409, 'CONNECTION_INVALID', 'Подключение агента нужно обновить');
    }
    const stored = await credentials.read(owned._id);
    if (!stored) {
      await connections.markInvalid(owned._id);
      return sendError(reply, 409, 'CONNECTION_INVALID', 'Подключение агента нужно обновить');
    }
    try {
      const items = await listAgentModels(owned.kind, owned.baseUrl, stored.apiToken);
      const fallback = owned.model ?? defaultModel(owned.kind, config);
      if (fallback && !items.some((item) => item.id === fallback)) {
        return { items: [{ id: fallback, label: fallback }, ...items] };
      }
      return { items };
    } catch (error) {
      if (isInvalidCredentials(error)) {
        await connections.markInvalid(owned._id);
        return sendError(reply, 401, 'INVALID_CREDENTIALS', 'Провайдер отклонил API-токен');
      }
      request.log.error({ err: error, kind: owned.kind }, 'Не удалось получить список моделей');
      const fallback = owned.model ?? defaultModel(owned.kind, config);
      if (fallback) return { items: [{ id: fallback, label: fallback }] };
      const message =
        error instanceof ProviderError ? error.message : 'Провайдер временно недоступен';
      return sendError(reply, 502, 'PROVIDER_ERROR', message);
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

  app.get('/agent/conversations', async (request, reply) => {
    const identity = requireIdentity(request, reply);
    if (!identity) return;
    const { flowId } = FlowQuery.parse(request.query);
    const docs = await conversations.listByFlow(identity.userId, flowId);
    return { items: docs.map(toConversationListItem) };
  });

  app.post('/agent/conversations', async (request, reply) => {
    const identity = requireIdentity(request, reply);
    if (!identity) return;
    const body = CreateConversationBody.parse(request.body);

    let flow;
    try {
      flow = await readOwnedFlow(config.FLOWS_URL, body.flowId, identity);
    } catch (error) {
      request.log.error({ err: error, flowId: body.flowId }, 'Не удалось прочитать Flow');
      return sendError(reply, 502, 'UPSTREAM_UNAVAILABLE', 'Сервис Flow временно недоступен');
    }
    if (!flow) return sendError(reply, 404, 'NOT_FOUND', 'Flow не найден');

    const owned = await connections.findOwned(body.connectionId, identity.userId);
    if (!owned) {
      return sendError(reply, 409, 'AGENT_NOT_CONNECTED', 'Сначала подключите агента');
    }
    if (owned.status !== 'active') {
      return sendError(reply, 409, 'CONNECTION_INVALID', 'Подключение агента нужно обновить');
    }

    const conversation = await conversations.create({
      ownerId: identity.userId,
      flowId: body.flowId,
      connectionId: owned._id.toHexString(),
      kind: owned.kind,
    });
    return { conversation: toConversationDto(conversation) };
  });

  app.get('/agent/conversations/:id', async (request, reply) => {
    const identity = requireIdentity(request, reply);
    if (!identity) return;
    const { id } = ConversationParams.parse(request.params);
    const conversation = await conversations.findOwned(id, identity.userId);
    if (!conversation) return sendError(reply, 404, 'NOT_FOUND', 'Диалог не найден');
    return { conversation: toConversationDto(conversation) };
  });

  app.delete('/agent/conversations/:id', async (request, reply) => {
    const identity = requireIdentity(request, reply);
    if (!identity) return;
    const { id } = ConversationParams.parse(request.params);
    const conversation = await conversations.deleteOwned(id, identity.userId);
    if (!conversation) return sendError(reply, 404, 'NOT_FOUND', 'Диалог не найден');
    return { ok: true as const };
  });

  app.post('/agent/chat', async (request, reply) => {
    const identity = requireIdentity(request, reply);
    if (!identity) return;
    const body = AgentChatBody.parse(request.body);

    let flow;
    try {
      flow = await readOwnedFlow(config.FLOWS_URL, body.flowId, identity);
    } catch (error) {
      request.log.error({ err: error, flowId: body.flowId }, 'Не удалось прочитать Flow');
      return sendError(reply, 502, 'UPSTREAM_UNAVAILABLE', 'Сервис Flow временно недоступен');
    }
    if (!flow) return sendError(reply, 404, 'NOT_FOUND', 'Flow не найден');
    const workingFlow = applyFlowDraft(flow, body.draft);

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
      : null;
    if (body.conversationId && (!conversation || conversation.flowId !== body.flowId)) {
      return sendError(reply, 404, 'NOT_FOUND', 'Диалог не найден');
    }
    if (
      conversation &&
      conversation.messages.length > 0 &&
      conversation.connectionId !== owned._id.toHexString()
    ) {
      return sendError(reply, 409, 'AGENT_LOCKED', 'Агента можно выбрать только в начале диалога');
    }
    if (!conversation) {
      conversation = await conversations.create({
        ownerId: identity.userId,
        flowId: body.flowId,
        connectionId: owned._id.toHexString(),
        kind: owned.kind,
      });
    } else if (
      conversation.connectionId !== owned._id.toHexString() ||
      conversation.kind !== owned.kind
    ) {
      const switched = await conversations.updateConnection(
        conversation._id,
        identity.userId,
        owned._id.toHexString(),
        owned.kind,
      );
      if (!switched) return sendError(reply, 500, 'INTERNAL', 'Не удалось сохранить диалог');
      conversation = switched;
    }

    const model =
      body.model ?? conversation.model ?? owned.model ?? defaultModel(owned.kind, config);
    const cursorAgentId =
      owned.kind === 'cursor' && conversation.model && model && conversation.model !== model
        ? null
        : conversation.cursorAgentId;

    const abort = new AbortController();
    const onClose = () => {
      if (!reply.raw.writableEnded) abort.abort();
    };
    reply.raw.on('close', onClose);
    const cancelledBeforeStart = beginChatRequest(body.requestId, abort);
    const stream = wantsChatStream(request);
    if (stream) beginChatStream(reply);

    const userMessage = newMessage('user', body.content);
    const history = [
      ...toChatHistory(conversation.messages),
      {
        role: userMessage.role,
        content: userMessage.content,
        thinking: userMessage.thinking,
        thinkingSignature: userMessage.thinkingSignature,
      },
    ];

    try {
      if (cancelledBeforeStart || abort.signal.aborted) {
        throw abortError(cursorAgentId);
      }
      const emitVisible = (text: string) => {
        if (stream) writeChatStream(reply, { type: 'text', text: visibleFlowAgentReply(text) });
      };
      let result = await completeChat({
        config,
        connection: owned,
        apiToken: stored.apiToken,
        flow: workingFlow,
        workspace: body.workspace,
        history,
        latestUserMessage: body.content,
        cursorAgentId,
        model,
        signal: abort.signal,
        stream: stream
          ? {
              onStatus: (status, label) =>
                writeChatStream(reply, { type: 'status', status, label }),
              onThinking: (text) => writeChatStream(reply, { type: 'thinking', text }),
              onText: emitVisible,
            }
          : undefined,
      });
      if (abort.signal.aborted) {
        throw abortError(owned.kind === 'cursor' ? result.cursorAgentId : undefined);
      }
      let parsed = splitFlowAgentReply(result.text);
      if (
        owned.kind === 'cursor' &&
        !parsed.data &&
        !parsed.instructions &&
        cursorReplyNeedsDraftRetry(parsed.reply)
      ) {
        request.log.warn(
          { flowId: body.flowId },
          'Cursor изменил Flow без черновика, повтор с просьбой прислать fences',
        );
        if (stream) {
          writeChatStream(reply, { type: 'status', status: 'working', label: 'draft' });
          writeChatStream(reply, { type: 'text', text: '' });
        }
        const retry = await completeChat({
          config,
          connection: owned,
          apiToken: stored.apiToken,
          flow: workingFlow,
          workspace: body.workspace,
          history,
          latestUserMessage:
            'The previous reply changed the Flow but omitted the required hidden fences. Send the visible answer again and include the full ```flow-data and ```flow-instructions fences for the current decision.',
          cursorAgentId: result.cursorAgentId,
          model,
          signal: abort.signal,
          stream: stream
            ? {
                onStatus: (status, label) =>
                  writeChatStream(reply, { type: 'status', status, label }),
                onThinking: (text) => writeChatStream(reply, { type: 'thinking', text }),
                onText: emitVisible,
              }
            : undefined,
        });
        if (abort.signal.aborted) {
          throw abortError(retry.cursorAgentId);
        }
        const retryParsed = splitFlowAgentReply(retry.text);
        if (retryParsed.data || retryParsed.instructions) {
          result = {
            ...retry,
            thinkingDurationMs: (result.thinkingDurationMs ?? 0) + (retry.thinkingDurationMs ?? 0),
          };
          parsed = retryParsed;
        }
      }
      const instructions =
        parsed.instructions ??
        (parsed.data?.entity && !workingFlow.instructions.trim()
          ? fallbackFlowInstructions(workingFlow, parsed.data)
          : null);
      const proposed: FlowDraft | null =
        parsed.data || instructions ? { data: parsed.data, instructions } : null;
      const draft: FlowDraft | null =
        proposed && isFlowDraftDirty(flow, proposed) ? proposed : null;
      if (parsed.dataError) {
        request.log.warn(
          { flowId: body.flowId, dataError: parsed.dataError },
          'Агент прислал слой данных, который не прошёл схему',
        );
      }
      if (!proposed || isFlowDraftEmpty(proposed)) {
        request.log.warn(
          { flowId: body.flowId },
          'Агент не предложил черновик слоя данных и инструкций Flow',
        );
      }
      const assistantMessage = newMessage('assistant', parsed.reply, {
        thinking: result.thinking,
        thinkingSignature: result.thinkingSignature,
        thinkingDurationMs: result.thinkingDurationMs,
        draft: draft && !isFlowDraftEmpty(draft) ? draft : null,
      });
      const updated = await conversations.appendMessages(
        conversation._id,
        [userMessage, assistantMessage],
        owned.kind === 'cursor' ? result.cursorAgentId : undefined,
        result.usage,
        model,
      );
      if (!updated) {
        if (stream) {
          writeChatStream(reply, {
            type: 'error',
            error: { code: 'INTERNAL', message: 'Не удалось сохранить диалог' },
          });
          reply.raw.end();
          return;
        }
        return sendError(reply, 500, 'INTERNAL', 'Не удалось сохранить диалог');
      }
      if (stream) {
        writeChatStream(reply, {
          type: 'done',
          conversation: toConversationDto(updated),
          flow,
        });
        reply.raw.end();
        return;
      }
      return { conversation: toConversationDto(updated), flow };
    } catch (error) {
      if (isAbortError(error) || abort.signal.aborted) {
        const abortedAgentId =
          error instanceof ChatAbortedError ? error.cursorAgentId : conversation.cursorAgentId;
        await conversations.appendMessages(
          conversation._id,
          [{ ...userMessage, canceled: true }],
          owned.kind === 'cursor' ? abortedAgentId : undefined,
          undefined,
          model,
        );
        request.log.info({ kind: owned.kind }, 'Запрос к агенту прерван');
        if (!reply.raw.writableEnded) {
          if (stream) {
            writeChatStream(reply, {
              type: 'error',
              error: { code: 'ABORTED', message: 'Запрос прерван' },
            });
            reply.raw.end();
            return;
          }
          return sendError(reply, 499, 'ABORTED', 'Запрос прерван');
        }
        return;
      }
      if (isInvalidCredentials(error)) {
        await connections.markInvalid(owned._id);
        if (stream && !reply.raw.writableEnded) {
          writeChatStream(reply, {
            type: 'error',
            error: { code: 'INVALID_CREDENTIALS', message: 'Провайдер отклонил API-токен' },
          });
          reply.raw.end();
          return;
        }
        return sendError(reply, 401, 'INVALID_CREDENTIALS', 'Провайдер отклонил API-токен');
      }
      request.log.error({ err: error, kind: owned.kind }, 'Ошибка ответа агента');
      const message = error instanceof ProviderError ? error.message : 'Агент временно недоступен';
      if (stream && !reply.raw.writableEnded) {
        writeChatStream(reply, {
          type: 'error',
          error: { code: 'PROVIDER_ERROR', message },
        });
        reply.raw.end();
        return;
      }
      return sendError(reply, 502, 'PROVIDER_ERROR', message);
    } finally {
      endChatRequest(body.requestId);
      reply.raw.off('close', onClose);
    }
  });

  app.post('/agent/chat/cancel', async (request, reply) => {
    const identity = requireIdentity(request, reply);
    if (!identity) return;
    const body = AgentChatCancelBody.parse(request.body);
    cancelChatRequest(body.requestId);
    return { ok: true as const };
  });

  app.post('/agent/transcribe', async (request, reply) => {
    const identity = requireIdentity(request, reply);
    if (!identity) return;
    const body = AgentTranscribeBody.parse(request.body);

    const owned = await connections.findOwned(body.connectionId, identity.userId);
    if (!owned || owned.status !== 'active') {
      return sendError(reply, 409, 'AGENT_NOT_CONNECTED', 'Сначала подключите агента');
    }

    const stored = await credentials.read(owned._id);
    if (!stored) {
      await connections.markInvalid(owned._id);
      return sendError(reply, 409, 'CONNECTION_INVALID', 'Подключение агента нужно обновить');
    }

    let audio: Buffer;
    try {
      audio = Buffer.from(body.audioBase64, 'base64');
    } catch {
      return sendError(reply, 400, 'VALIDATION_FAILED', 'Некорректная аудиозапись');
    }
    if (audio.length === 0) {
      return sendError(reply, 400, 'VALIDATION_FAILED', 'Пустая аудиозапись');
    }

    const selectedModel = body.model || owned.model || defaultModel(owned.kind, config);
    if (!selectedModel) {
      return sendError(reply, 400, 'VALIDATION_FAILED', 'Выберите модель для диктовки');
    }

    const targets =
      owned.kind === 'cursor'
        ? (await connections.listByOwner(identity.userId))
            .filter(
              (doc) => doc.status === 'active' && (doc.kind === 'openai' || doc.kind === 'claude'),
            )
            .sort((left, right) => (left.kind === 'openai' ? -1 : right.kind === 'openai' ? 1 : 0))
        : [owned];
    if (targets.length === 0) {
      return sendError(
        reply,
        409,
        'AGENT_NOT_CONNECTED',
        'API Cursor не принимает аудио. Для диктовки подключите OpenAI или Claude',
      );
    }

    let firstError: unknown;
    for (const target of targets) {
      const targetStored = target._id.equals(owned._id)
        ? stored
        : await credentials.read(target._id);
      if (!targetStored) {
        await connections.markInvalid(target._id);
        continue;
      }
      let model: string | null = null;
      try {
        model =
          target.kind === 'openai' && owned.kind === 'cursor'
            ? await resolveOpenAiTranscribeModel(target.baseUrl, targetStored.apiToken)
            : target._id.equals(owned._id)
              ? selectedModel
              : (target.model ?? defaultModel(target.kind, config));
        if (!model) continue;
        const input = {
          baseUrl: target.baseUrl,
          apiToken: targetStored.apiToken,
          model,
          mimeType: body.mimeType,
          audio,
        };
        const text =
          target.kind === 'claude' ? await transcribeClaude(input) : await transcribeOpenAi(input);
        return { text };
      } catch (error) {
        firstError ??= error;
        if (isInvalidCredentials(error)) {
          await connections.markInvalid(target._id);
        }
        request.log.error(
          {
            err: error,
            kind: target.kind,
            model,
            status: error instanceof ProviderError ? error.status : undefined,
          },
          'Ошибка расшифровки речи',
        );
      }
    }

    if (isInvalidCredentials(firstError)) {
      return sendError(reply, 401, 'INVALID_CREDENTIALS', 'Провайдер отклонил API-токен');
    }
    const message =
      firstError instanceof ProviderError ? firstError.message : 'Не удалось расшифровать запись';
    const status =
      firstError instanceof ProviderError && firstError.status < 500 ? firstError.status : 502;
    return sendError(reply, status, 'PROVIDER_ERROR', message);
  });
}

function cursorReplyNeedsDraftRetry(reply: string): boolean {
  return /слой данных|data layer|фильтр|filter|черновик|draft|инструкц/i.test(reply);
}

function wantsChatStream(request: FastifyRequest): boolean {
  const accept = request.headers.accept ?? '';
  return accept.includes('text/event-stream');
}

function beginChatStream(reply: FastifyReply): void {
  reply.hijack();
  reply.raw.writeHead(200, {
    'content-type': 'text/event-stream; charset=utf-8',
    'cache-control': 'no-cache, no-transform',
    connection: 'keep-alive',
    'x-accel-buffering': 'no',
  });
}

function writeChatStream(reply: FastifyReply, event: AgentChatStreamEvent): void {
  if (reply.raw.writableEnded) return;
  reply.raw.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
}
