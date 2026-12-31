import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router';
import type { AgentKind, ConversationMessage, ConversationUsage } from '@tacker/shared';
import { ApiError } from '../api/client';
import {
  useAgentChat,
  useAgentsCatalog,
  useConversation,
  useConversations,
  useCreateConversation,
  useDeleteConversation,
} from '../agents/useAgents';
import {
  clearLocalFlowChatDraft,
  readLocalFlowChatDraft,
  readLocalFlowChats,
  writeLocalFlowChatDraft,
  writeLocalFlowChats,
} from '../flows/chatStorage';
import { flowViewPath } from '../flows/paths';
import { useFlow, useUpdateFlow } from '../flows/useFlows';
import {
  AgentIcon,
  Alert,
  AppContent,
  Breadcrumb,
  Button,
  Composer,
  DialogHeader,
  EmptyState,
  Icon,
  IconButton,
  Menu,
  MenuItem,
  Message,
  MessageThread,
  Modal,
  Spinner,
  SplitPane,
  Stack,
  Tabs,
  TabStrip,
  Text,
  Textarea,
  TopBar,
  cx,
} from '../ui';
import styles from './FlowPage.module.css';

type FlowLayer = 'data' | 'visualization' | 'instructions';

function formatThought(
  durationMs: number | null,
  thought: string,
  thoughtFor: (seconds: number) => string,
) {
  if (!durationMs) return thought;
  return thoughtFor(Math.max(1, Math.round(durationMs / 1000)));
}

function formatUsage(usage: ConversationUsage | null | undefined) {
  if (!usage) return null;
  if (usage.tokensRemaining !== null && usage.tokensLimit !== null) {
    return {
      key: 'flow.usageTokensLimit' as const,
      remaining: usage.tokensRemaining,
      limit: usage.tokensLimit,
    };
  }
  if (usage.requestsRemaining !== null && usage.requestsLimit !== null) {
    return {
      key: 'flow.usageRequestsLimit' as const,
      remaining: usage.requestsRemaining,
      limit: usage.requestsLimit,
    };
  }
  if (usage.inputTokens !== null || usage.outputTokens !== null) {
    return {
      key: 'flow.usageTokens' as const,
      count: (usage.inputTokens ?? 0) + (usage.outputTokens ?? 0),
    };
  }
  return null;
}

function chatErrorKey(error: unknown) {
  if (error instanceof ApiError && error.code === 'AGENT_NOT_CONNECTED') {
    return 'home.agentNeedConnect' as const;
  }
  if (error instanceof ApiError && error.code === 'INVALID_CREDENTIALS') {
    return 'home.agentInvalidToken' as const;
  }
  if (error instanceof ApiError && error.code === 'AGENT_LOCKED') {
    return 'flow.agentLocked' as const;
  }
  return 'home.agentFailed' as const;
}

export function FlowPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { flowId } = useParams();
  const flowQuery = useFlow(flowId);
  const updateFlow = useUpdateFlow(flowId);
  const catalog = useAgentsCatalog();
  const conversationsQuery = useConversations(flowId);
  const createConversation = useCreateConversation(flowId);
  const deleteConversation = useDeleteConversation(flowId);
  const chat = useAgentChat(flowId);
  const [layer, setLayer] = useState<FlowLayer>('data');
  const connected = useMemo(
    () =>
      (catalog.data?.items ?? []).filter(
        (item) => item.connection?.status === 'active' && item.connection,
      ),
    [catalog.data],
  );
  const conversations = conversationsQuery.data?.items ?? [];
  const [activeId, setActiveId] = useState<string | null>(null);
  const conversationQuery = useConversation(activeId ?? undefined);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [failedText, setFailedText] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [cachedMessages, setCachedMessages] = useState<ConversationMessage[]>([]);
  const [hydratedFlowId, setHydratedFlowId] = useState<string | null>(null);
  const [hydratedChatId, setHydratedChatId] = useState<string | null>(null);
  const [instructionsDraft, setInstructionsDraft] = useState('');
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [chatWidth, setChatWidth] = useState(() => {
    const stored = Number(sessionStorage.getItem('tacker.flow.chatWidth'));
    if (Number.isFinite(stored) && stored > 0) return stored;
    return Number.parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue('--size-flow-chat'),
    );
  });
  const [chatStacked, setChatStacked] = useState(false);
  const savedInstructions = useRef('');
  const saveInstructions = useRef(updateFlow.mutate);
  saveInstructions.current = updateFlow.mutate;
  const conversation = conversationQuery.data?.conversation ?? null;
  const serverMessages = conversation?.messages ?? [];
  const messages = serverMessages.length > 0 ? serverMessages : cachedMessages;
  const locked = messages.length > 0;
  const activeConnectionId = locked
    ? (conversation?.connectionId ?? selectedId)
    : (selectedId ?? conversation?.connectionId ?? connected[0]?.connection?.id ?? null);
  const activeKind: AgentKind | null =
    connected.find((item) => item.connection?.id === activeConnectionId)?.kind ??
    conversation?.kind ??
    null;

  useEffect(() => {
    if (!flowId) return;
    const stored = readLocalFlowChats(flowId);
    setActiveId(stored.activeId);
    setHydratedFlowId(flowId);
  }, [flowId]);

  useEffect(() => {
    if (!flowId || hydratedFlowId !== flowId || conversationsQuery.isPending) return;
    if (activeId && conversations.some((item) => item.id === activeId)) return;
    if (activeId && (conversationsQuery.isFetching || createConversation.isPending)) return;
    const stored = readLocalFlowChats(flowId);
    const nextId =
      (stored.activeId && conversations.some((item) => item.id === stored.activeId)
        ? stored.activeId
        : conversations.at(-1)?.id) ?? null;
    setActiveId(nextId);
  }, [
    activeId,
    conversations,
    conversationsQuery.isFetching,
    conversationsQuery.isPending,
    createConversation.isPending,
    flowId,
    hydratedFlowId,
  ]);

  useEffect(() => {
    if (!flowId || !activeId || hydratedFlowId !== flowId) return;
    const stored = readLocalFlowChatDraft(flowId, activeId);
    setCachedMessages(stored.messages);
    setFailedText(stored.failedText);
    setLocalError(stored.error);
    if (stored.connectionId) setSelectedId(stored.connectionId);
    setHydratedChatId(activeId);
  }, [activeId, flowId, hydratedFlowId]);

  useEffect(() => {
    if (
      !flowId ||
      !activeId ||
      hydratedFlowId !== flowId ||
      hydratedChatId !== activeId ||
      conversationQuery.isPending
    ) {
      return;
    }
    if (serverMessages.length > 0) {
      setCachedMessages(serverMessages);
    }
    writeLocalFlowChatDraft(
      flowId,
      activeId,
      {
        messages: serverMessages.length > 0 ? serverMessages : cachedMessages,
        failedText,
        error: localError,
        connectionId: activeConnectionId,
      },
      activeId,
    );
  }, [
    activeConnectionId,
    activeId,
    cachedMessages,
    conversationQuery.isPending,
    failedText,
    flowId,
    hydratedChatId,
    hydratedFlowId,
    localError,
    serverMessages,
  ]);

  const flow = flowQuery.data?.flow ?? null;

  useEffect(() => {
    if (!flow) return;
    setInstructionsDraft((current) =>
      current === savedInstructions.current ? flow.instructions : current,
    );
    savedInstructions.current = flow.instructions;
  }, [flow]);

  useEffect(() => {
    if (!flowId || !flow) return;
    if (instructionsDraft === flow.instructions) return;
    const timer = window.setTimeout(() => {
      saveInstructions.current(
        { instructions: instructionsDraft },
        {
          onSuccess: (data) => {
            savedInstructions.current = data.flow.instructions;
          },
        },
      );
    }, 400);
    return () => window.clearTimeout(timer);
  }, [flow, flowId, instructionsDraft]);

  const pendingText = chat.isPending ? chat.variables?.content : failedText;
  const showThread = messages.length > 0 || Boolean(pendingText) || Boolean(localError);

  if (flowQuery.isPending) {
    return (
      <>
        <TopBar title={t('home.section.flows')} />
        <AppContent>
          <Spinner />
        </AppContent>
      </>
    );
  }

  if (!flow) {
    return (
      <>
        <TopBar title={t('home.section.flows')} />
        <AppContent>
          <EmptyState
            icon="board"
            title={t('flow.notFound')}
            action={<Button onClick={() => navigate('/')}>{t('flow.backToList')}</Button>}
          />
        </AppContent>
      </>
    );
  }

  const persist = (next: {
    conversationId?: string | null;
    messages?: ConversationMessage[];
    failedText?: string | null;
    error?: string | null;
  }) => {
    const conversationId = next.conversationId ?? activeId;
    if (!flowId || !conversationId) return;
    writeLocalFlowChatDraft(
      flowId,
      conversationId,
      {
        messages: next.messages ?? (serverMessages.length > 0 ? serverMessages : cachedMessages),
        failedText: next.failedText === undefined ? failedText : next.failedText,
        error: next.error === undefined ? localError : next.error,
        connectionId: activeConnectionId,
      },
      conversationId,
    );
  };

  const selectConversation = (id: string) => {
    if (!flowId) return;
    setActiveId(id);
    writeLocalFlowChats(flowId, { ...readLocalFlowChats(flowId), activeId: id });
  };

  const onNewChat = () => {
    if (!flowId || !activeConnectionId) {
      navigate('/agents');
      return;
    }
    const current = conversations.find((item) => item.id === activeId);
    const currentEmpty =
      current && current.messageCount === 0 && messages.length === 0 && !failedText && !localError;
    if (currentEmpty) return;
    createConversation.mutate(
      { flowId, connectionId: activeConnectionId },
      {
        onSuccess: (data) => {
          selectConversation(data.conversation.id);
          setCachedMessages([]);
          setFailedText(null);
          setLocalError(null);
        },
      },
    );
  };

  const removeConversation = (id: string) => {
    deleteConversation.mutate(id, {
      onSuccess: () => {
        if (flowId) clearLocalFlowChatDraft(flowId, id);
        setPendingDeleteId(null);
        if (activeId !== id) return;
        const remaining = conversations.filter((item) => item.id !== id);
        const nextId = remaining.at(-1)?.id ?? null;
        setActiveId(nextId);
        setCachedMessages([]);
        setFailedText(null);
        setLocalError(null);
        if (flowId) {
          writeLocalFlowChats(flowId, { ...readLocalFlowChats(flowId), activeId: nextId });
        }
      },
    });
  };

  const onCloseChat = (id: string) => {
    const item = conversations.find((entry) => entry.id === id);
    const draft = flowId ? readLocalFlowChatDraft(flowId, id) : null;
    const hasMessages =
      (item?.messageCount ?? 0) > 0 ||
      (draft?.messages.length ?? 0) > 0 ||
      Boolean(draft?.failedText);
    if (hasMessages) {
      setPendingDeleteId(id);
      return;
    }
    removeConversation(id);
  };

  const onSubmit = (value: string) => {
    if (!activeConnectionId || !flowId) {
      navigate('/agents');
      return;
    }
    const send = (conversationId: string) => {
      setFailedText(null);
      setLocalError(null);
      persist({ conversationId, failedText: null, error: null });
      chat.mutate(
        {
          content: value,
          flowId,
          connectionId: activeConnectionId,
          conversationId,
        },
        {
          onSuccess: (data) => {
            setActiveId(data.conversation.id);
            setCachedMessages(data.conversation.messages);
            setFailedText(null);
            setLocalError(null);
            persist({
              conversationId: data.conversation.id,
              messages: data.conversation.messages,
              failedText: null,
              error: null,
            });
          },
          onError: (error) => {
            const message = t(chatErrorKey(error));
            setFailedText(value);
            setLocalError(message);
            persist({ conversationId, failedText: value, error: message });
          },
        },
      );
    };

    if (activeId) {
      send(activeId);
      return;
    }
    createConversation.mutate(
      { flowId, connectionId: activeConnectionId },
      {
        onSuccess: (data) => {
          selectConversation(data.conversation.id);
          send(data.conversation.id);
        },
        onError: (error) => {
          setLocalError(t(chatErrorKey(error)));
        },
      },
    );
  };

  const dataSettings = flow.settings.data;
  const visualizationSettings = flow.settings.visualization;
  const usage = formatUsage(conversation?.usage);
  const usageLabel = usage
    ? usage.key === 'flow.usageTokens'
      ? t(usage.key, { count: usage.count })
      : t(usage.key, { remaining: usage.remaining, limit: usage.limit })
    : null;
  const busy =
    chat.isPending ||
    catalog.isPending ||
    createConversation.isPending ||
    deleteConversation.isPending;

  return (
    <>
      <div className={cx(styles.editor, chatStacked && styles.stacked)}>
        <TopBar
          title={
            <Breadcrumb
              label={t('flow.editBreadcrumb')}
              items={[
                {
                  id: 'flow',
                  label: flow.title,
                  onClick: () => navigate(flowViewPath(flow.id)),
                },
                { id: 'edit', label: t('flow.edit') },
              ]}
            />
          }
          endInset={chatStacked ? undefined : chatWidth || undefined}
        />
        <div className={styles.workspace}>
          <SplitPane
            startMinToken="--size-flow-view-min"
            endMinToken="--size-flow-chat-min"
            defaultEndToken="--size-flow-chat"
            storageKey="tacker.flow.chatWidth"
            handleLabel={t('flow.resizeChat')}
            onEndSizeChange={setChatWidth}
            onStackedChange={setChatStacked}
            start={
              <section className={styles.view}>
                <div className={styles.viewHead}>
                  <Tabs
                    items={[
                      { id: 'data', label: t('flow.layer.data') },
                      { id: 'visualization', label: t('flow.layer.visualization') },
                      { id: 'instructions', label: t('flow.layer.instructions') },
                    ]}
                    value={layer}
                    onChange={(id) => setLayer(id as FlowLayer)}
                  />
                </div>
                <div
                  className={cx(
                    layer === 'instructions' ? styles.viewBodyFill : styles.viewBody,
                    ((layer === 'data' &&
                      !(dataSettings.description || dataSettings.entity || dataSettings.filter)) ||
                      (layer === 'visualization' &&
                        !(visualizationSettings.description || visualizationSettings.schema))) &&
                      styles.viewBodyEmpty,
                  )}
                >
                  {layer === 'data' ? (
                    dataSettings.description || dataSettings.entity || dataSettings.filter ? (
                      <Stack gap={6}>
                        <Text weight="medium">{t('flow.layer.data')}</Text>
                        <Text tone="muted">
                          {dataSettings.description || t('flow.dataEmptyDescription')}
                        </Text>
                      </Stack>
                    ) : (
                      <EmptyState
                        icon="list"
                        title={t('flow.dataEmptyTitle')}
                        description={t('flow.dataEmptyDescription')}
                      />
                    )
                  ) : layer === 'visualization' ? (
                    visualizationSettings.description || visualizationSettings.schema ? (
                      <Stack gap={6}>
                        <Text weight="medium">{t('flow.layer.visualization')}</Text>
                        <Text tone="muted">
                          {visualizationSettings.description || t('flow.viewEmptyDescription')}
                        </Text>
                      </Stack>
                    ) : (
                      <EmptyState
                        icon="layout"
                        title={t('flow.viewEmptyTitle')}
                        description={t('flow.viewEmptyDescription')}
                      />
                    )
                  ) : (
                    <Textarea
                      className={styles.instructions}
                      value={instructionsDraft}
                      placeholder={t('flow.instructionsPlaceholder')}
                      aria-label={t('flow.layer.instructions')}
                      onChange={(event) => setInstructionsDraft(event.target.value)}
                    />
                  )}
                </div>
              </section>
            }
            end={
              <section className={cx(styles.chat, !chatStacked && styles.chatSplit)}>
                <div className={styles.chatHead}>
                  <TabStrip
                    items={conversations.map((item) => ({
                      id: item.id,
                      label: item.title || t('flow.untitledChat'),
                      icon: <Icon name="chat" size="sm" />,
                    }))}
                    value={activeId ?? ''}
                    onChange={selectConversation}
                    onClose={onCloseChat}
                    closeLabel={t('flow.closeChat')}
                    actions={
                      <IconButton
                        label={t('home.newChat')}
                        size="sm"
                        onClick={onNewChat}
                        disabled={busy}
                      >
                        <Icon name="plus" size="sm" />
                      </IconButton>
                    }
                  />
                </div>
                {catalog.isPending ||
                conversationsQuery.isPending ||
                conversationQuery.isPending ? (
                  <Spinner />
                ) : null}
                {showThread ? (
                  <MessageThread>
                    {messages.map((message) => (
                      <Message
                        key={message.id}
                        role={message.role}
                        thinking={message.thinking}
                        thinkingLabel={
                          message.role === 'assistant' &&
                          (message.thinking || message.thinkingDurationMs)
                            ? formatThought(
                                message.thinkingDurationMs,
                                t('flow.thought'),
                                (seconds) => t('flow.thoughtFor', { seconds }),
                              )
                            : undefined
                        }
                      >
                        {message.content}
                      </Message>
                    ))}
                    {pendingText ? <Message role="user">{pendingText}</Message> : null}
                    {chat.isPending ? (
                      <Message role="assistant" pending thinkingLabel={t('flow.thinking')} />
                    ) : null}
                    {localError && !chat.isPending ? (
                      <Alert tone="danger">{localError}</Alert>
                    ) : null}
                  </MessageThread>
                ) : (
                  <Stack grow align="center" className={styles.chatEmpty}>
                    <EmptyState
                      icon="chat"
                      title={t('flow.chatEmptyTitle')}
                      description={
                        connected.length > 0
                          ? t('flow.chatEmptyDescription')
                          : t('home.agentNeedConnect')
                      }
                      action={
                        connected.length === 0 ? (
                          <Button variant="primary" onClick={() => navigate('/agents')}>
                            {t('home.connectAgent')}
                          </Button>
                        ) : null
                      }
                    />
                  </Stack>
                )}
                <Composer
                  placeholder={t('flow.composerPlaceholder')}
                  disabled={busy}
                  usage={usageLabel}
                  agent={
                    connected.length > 0 ? (
                      <Menu
                        inline
                        placement="up"
                        disabled={locked}
                        trigger={
                          <button
                            type="button"
                            className={styles.agentPick}
                            disabled={locked}
                            aria-label={t('home.agentSelect')}
                          >
                            {activeKind ? <AgentIcon kind={activeKind} size="sm" /> : null}
                            <span>
                              {activeKind === 'claude'
                                ? t('agent.claude')
                                : activeKind === 'cursor'
                                  ? t('agent.cursor')
                                  : activeKind === 'openai'
                                    ? t('agent.openai')
                                    : t('home.agentSelect')}
                            </span>
                            {locked ? null : <Icon name="chevronDown" size="sm" />}
                          </button>
                        }
                      >
                        {connected.map((item) => (
                          <MenuItem
                            key={item.connection!.id}
                            icon={<AgentIcon kind={item.kind} size="sm" />}
                            onClick={() => setSelectedId(item.connection!.id)}
                          >
                            {item.kind === 'claude'
                              ? t('agent.claude')
                              : item.kind === 'cursor'
                                ? t('agent.cursor')
                                : t('agent.openai')}
                          </MenuItem>
                        ))}
                      </Menu>
                    ) : null
                  }
                  onSubmit={onSubmit}
                />
              </section>
            }
          />
        </div>
      </div>
      <Modal
        open={Boolean(pendingDeleteId)}
        onClose={() => setPendingDeleteId(null)}
        labelledBy="delete-chat-title"
        size="compact"
      >
        <DialogHeader
          title={t('flow.deleteChatTitle')}
          titleId="delete-chat-title"
          closeLabel={t('flow.deleteChatCancel')}
          onClose={() => setPendingDeleteId(null)}
        />
        <div className={styles.confirmBody}>
          <Text>{t('flow.deleteChatDescription')}</Text>
          <div className={styles.confirmActions}>
            <Button onClick={() => setPendingDeleteId(null)}>{t('flow.deleteChatCancel')}</Button>
            <Button
              variant="danger"
              onClick={() => pendingDeleteId && removeConversation(pendingDeleteId)}
              disabled={deleteConversation.isPending}
            >
              {t('flow.deleteChatConfirm')}
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
