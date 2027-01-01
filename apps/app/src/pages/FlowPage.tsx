import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router';
import {
  applyFlowDraft,
  isFlowDraftDirty,
  isFlowDraftEmpty,
  type AgentKind,
  type ConversationMessage,
  type ConversationUsage,
  type FlowDraft,
} from '@tacker/shared';
import { ApiError } from '../api/client';
import { readStoredAgentModel, writeStoredAgentModel } from '../agents/modelStorage';
import { dictationTarget } from '../agents/transcription';
import { thinkingPhrases } from '../locale/thinkingPhrases.js';
import {
  isChatAbortError,
  useAgentChat,
  useAgentModels,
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
import { FlowDataLayer } from '../flows/FlowDataLayer';
import {
  clearDismissedFlowDraftId,
  clearLocalFlowDraft,
  readDismissedFlowDraftId,
  readLocalFlowDraft,
  writeDismissedFlowDraftId,
  writeLocalFlowDraft,
} from '../flows/flowDraftStorage';
import { flowViewPath } from '../flows/paths';
import { useFlow, useUpdateFlow } from '../flows/useFlows';
import {
  AgentIcon,
  Alert,
  AppContent,
  Breadcrumb,
  Button,
  ChatDraftCard,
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

function liveThinkingLabel(
  live: { status: 'thinking' | 'working' | 'replying'; label?: string },
  t: ReturnType<typeof useTranslation>['t'],
) {
  if (live.status === 'replying') return t('flow.replying');
  if (live.status === 'working' && live.label === 'draft') return t('flow.updatingDraft');
  if (live.status === 'working' && live.label) return t('flow.workingTool', { name: live.label });
  if (live.status === 'working') return t('flow.working');
  return t('flow.thinking');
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
  const [pickedModel, setPickedModel] = useState<string | null>(null);
  const [failedText, setFailedText] = useState<string | null>(null);
  const [stoppedText, setStoppedText] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [cachedMessages, setCachedMessages] = useState<ConversationMessage[]>([]);
  const [hydratedFlowId, setHydratedFlowId] = useState<string | null>(null);
  const [hydratedChatId, setHydratedChatId] = useState<string | null>(null);
  const [instructionsDraft, setInstructionsDraft] = useState('');
  const [instructionsReady, setInstructionsReady] = useState(false);
  const [flowDraft, setFlowDraft] = useState<FlowDraft | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [chatWidth, setChatWidth] = useState(() => {
    const stored = Number(sessionStorage.getItem('tacker.flow.chatWidth'));
    if (Number.isFinite(stored) && stored > 0) return stored;
    return Number.parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue('--size-flow-chat'),
    );
  });
  const [chatOpen, setChatOpen] = useState(true);
  const savedInstructions = useRef('');
  const lastPreviewInstructions = useRef<string | null>(null);
  const instructionsSynced = useRef(false);
  const ensuredChatFlowId = useRef<string | null>(null);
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
  const modelsQuery = useAgentModels(activeConnectionId ?? undefined);
  const models = modelsQuery.data?.items ?? [];
  const connectionModel =
    connected.find((item) => item.connection?.id === activeConnectionId)?.connection?.model ?? null;
  const preferredModels = [
    pickedModel,
    conversation?.model ?? null,
    activeConnectionId ? readStoredAgentModel(activeConnectionId) : null,
    connectionModel,
  ];
  const activeModel =
    preferredModels.find(
      (item) => item && (models.length === 0 || models.some((model) => model.id === item)),
    ) ??
    models[0]?.id ??
    preferredModels.find((item) => item) ??
    null;
  const activeModelLabel =
    models.find((item) => item.id === activeModel)?.label ?? activeModel ?? t('flow.modelSelect');

  useEffect(() => {
    if (!flowId) return;
    const stored = readLocalFlowChats(flowId);
    setActiveId(stored.activeId);
    setFlowDraft(readLocalFlowDraft(flowId));
    lastPreviewInstructions.current = null;
    instructionsSynced.current = false;
    setInstructionsReady(false);
    setHydratedFlowId(flowId);
  }, [flowId]);

  useEffect(() => {
    setPickedModel(null);
  }, [activeId, activeConnectionId]);

  useEffect(() => {
    if (!flowId || hydratedFlowId !== flowId || conversationsQuery.isPending) return;
    if (deleteConversation.isPending || createConversation.isPending) return;
    if (activeId && conversations.some((item) => item.id === activeId)) return;
    if (activeId && conversationsQuery.isFetching) return;
    const stored = readLocalFlowChats(flowId);
    const nextId =
      (stored.activeId && conversations.some((item) => item.id === stored.activeId)
        ? stored.activeId
        : conversations.at(-1)?.id) ?? null;
    if (nextId === activeId) return;
    setActiveId(nextId);
  }, [
    activeId,
    conversations,
    conversationsQuery.isFetching,
    conversationsQuery.isPending,
    createConversation.isPending,
    deleteConversation.isPending,
    flowId,
    hydratedFlowId,
  ]);

  useEffect(() => {
    if (!flowId || hydratedFlowId !== flowId) return;
    if (conversationsQuery.isPending || catalog.isPending) return;
    if (ensuredChatFlowId.current === flowId) return;
    if (conversations.length > 0 || !activeConnectionId) {
      ensuredChatFlowId.current = flowId;
      return;
    }
    if (createConversation.isPending) return;
    ensuredChatFlowId.current = flowId;
    createConversation.mutate(
      { flowId, connectionId: activeConnectionId },
      {
        onSuccess: (data) => {
          selectConversation(data.conversation.id);
        },
        onError: () => {
          ensuredChatFlowId.current = null;
        },
      },
    );
  }, [
    activeConnectionId,
    catalog.isPending,
    conversations.length,
    conversationsQuery.isPending,
    createConversation,
    flowId,
    hydratedFlowId,
  ]);

  useEffect(() => {
    if (!flowId || !activeId || hydratedFlowId !== flowId) return;
    const stored = readLocalFlowChatDraft(flowId, activeId);
    setCachedMessages(stored.messages);
    setFailedText(stored.failedText);
    setStoppedText(null);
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
  const previewFlow = useMemo(
    () => (flow ? applyFlowDraft(flow, flowDraft) : null),
    [flow, flowDraft],
  );

  useEffect(() => {
    if (!flow || !flowId) return;
    if (flowDraft && !isFlowDraftDirty(flow, flowDraft)) {
      if (!instructionsReady || instructionsDraft === flow.instructions) {
        clearLocalFlowDraft(flowId);
        setFlowDraft(null);
      }
      return;
    }
    if (flowDraft) return;
    const lastMessage = [...messages]
      .reverse()
      .find(
        (message) =>
          message.role === 'assistant' && message.draft && !isFlowDraftEmpty(message.draft),
      );
    const lastDraft = lastMessage?.draft;
    if (!lastMessage || !lastDraft) return;
    if (readDismissedFlowDraftId(flowId) === lastMessage.id) return;
    if (!isFlowDraftDirty(flow, lastDraft)) return;
    writeLocalFlowDraft(flowId, lastDraft);
    setFlowDraft(lastDraft);
  }, [flow, flowDraft, flowId, instructionsDraft, instructionsReady, messages]);

  useEffect(() => {
    if (!previewFlow) return;
    if (lastPreviewInstructions.current === previewFlow.instructions) return;
    const previous = lastPreviewInstructions.current;
    lastPreviewInstructions.current = previewFlow.instructions;
    instructionsSynced.current = false;
    setInstructionsDraft((current) =>
      previous === null || current === previous ? previewFlow.instructions : current,
    );
    savedInstructions.current = previewFlow.instructions;
  }, [previewFlow?.id, previewFlow?.instructions]);

  useEffect(() => {
    if (previewFlow && instructionsDraft === previewFlow.instructions) {
      instructionsSynced.current = true;
      setInstructionsReady(true);
    }
  }, [instructionsDraft, previewFlow?.instructions]);

  useEffect(() => {
    if (!flowId || !flow || !previewFlow || !instructionsSynced.current) return;
    if (
      savedInstructions.current !== previewFlow.instructions &&
      instructionsDraft !== previewFlow.instructions
    ) {
      return;
    }
    if (instructionsDraft === (flowDraft?.instructions ?? flow.instructions)) return;
    const next = { data: flowDraft?.data ?? null, instructions: instructionsDraft };
    if (!isFlowDraftDirty(flow, next)) {
      clearLocalFlowDraft(flowId);
      setFlowDraft(null);
      savedInstructions.current = flow.instructions;
      return;
    }
    writeLocalFlowDraft(flowId, next);
    setFlowDraft(next);
    savedInstructions.current = instructionsDraft;
  }, [flow, flowDraft, flowId, instructionsDraft, previewFlow]);

  const pendingText = chat.isPending ? chat.variables?.content : (failedText ?? stoppedText);
  const uncommitted = Boolean(
    flow &&
      instructionsReady &&
      (isFlowDraftDirty(flow, flowDraft) || instructionsDraft !== flow.instructions),
  );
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
    if (!flowId) return;
    const remaining = conversations.filter((item) => item.id !== id);
    const nextId = activeId === id ? (remaining.at(-1)?.id ?? null) : activeId;
    if (activeId === id) {
      setActiveId(nextId);
      setCachedMessages([]);
      setFailedText(null);
      setLocalError(null);
      writeLocalFlowChats(flowId, { ...readLocalFlowChats(flowId), activeId: nextId });
    }
    clearLocalFlowChatDraft(flowId, id);
    deleteConversation.mutate(id, {
      onSuccess: () => {
        setPendingDeleteId(null);
      },
      onError: () => {
        setPendingDeleteId(null);
        if (activeId === id) {
          setActiveId(id);
          writeLocalFlowChats(flowId, { ...readLocalFlowChats(flowId), activeId: id });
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
      setStoppedText(null);
      setLocalError(null);
      persist({ conversationId, failedText: null, error: null });
      chat.mutate(
        {
          content: value,
          flowId,
          connectionId: activeConnectionId,
          conversationId,
          model: activeModel ?? undefined,
          draft: uncommitted
            ? { data: flowDraft?.data ?? null, instructions: instructionsDraft }
            : undefined,
        },
        {
          onSuccess: (data) => {
            setActiveId(data.conversation.id);
            setCachedMessages(data.conversation.messages);
            setFailedText(null);
            setStoppedText(null);
            setLocalError(null);
            const nextDraft = [...data.conversation.messages]
              .reverse()
              .find((message) => message.role === 'assistant' && message.draft)?.draft;
            if (
              nextDraft &&
              !isFlowDraftEmpty(nextDraft) &&
              flowId &&
              isFlowDraftDirty(data.flow, nextDraft)
            ) {
              writeLocalFlowDraft(flowId, nextDraft);
              clearDismissedFlowDraftId(flowId);
              setFlowDraft(nextDraft);
            }
            persist({
              conversationId: data.conversation.id,
              messages: data.conversation.messages,
              failedText: null,
              error: null,
            });
          },
          onError: (error) => {
            if (isChatAbortError(error)) {
              setFailedText(null);
              setStoppedText(value);
              setLocalError(null);
              persist({ conversationId, failedText: null, error: null });
              void (async () => {
                for (let attempt = 0; attempt < 20; attempt += 1) {
                  const result = await conversationQuery.refetch();
                  const next = result.data?.conversation.messages;
                  if (
                    next?.some((message) => message.role === 'user' && message.content === value)
                  ) {
                    setCachedMessages(next);
                    setStoppedText(null);
                    return;
                  }
                  await new Promise((resolve) => window.setTimeout(resolve, 150));
                }
              })();
              return;
            }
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

  const dataSettings = previewFlow?.settings.data ?? flow.settings.data;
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

  const lastDraftMessage = [...messages]
    .reverse()
    .find(
      (message) => message.role === 'assistant' && message.draft && !isFlowDraftEmpty(message.draft),
    );

  const saveUncommitted = () => {
    if (!flowId || !flow) return;
    updateFlow.mutate(
      {
        settings: {
          data: (previewFlow ?? flow).settings.data,
          visualization: flow.settings.visualization,
        },
        instructions: instructionsDraft || flowDraft?.instructions || flow.instructions,
      },
      {
        onSuccess: (data) => {
          if (lastDraftMessage) {
            writeDismissedFlowDraftId(flowId, lastDraftMessage.id);
          }
          clearLocalFlowDraft(flowId);
          setFlowDraft(null);
          setInstructionsDraft(data.flow.instructions);
          savedInstructions.current = data.flow.instructions;
          lastPreviewInstructions.current = data.flow.instructions;
          instructionsSynced.current = true;
          setInstructionsReady(true);
        },
      },
    );
  };

  const discardUncommitted = () => {
    if (!flowId || !flow) return;
    if (lastDraftMessage) {
      writeDismissedFlowDraftId(flowId, lastDraftMessage.id);
    }
    clearLocalFlowDraft(flowId);
    setFlowDraft(null);
    setInstructionsDraft(flow.instructions);
    savedInstructions.current = flow.instructions;
    instructionsSynced.current = true;
    setInstructionsReady(true);
  };

  return (
    <>
      <div className={styles.editor}>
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
          endInset={chatOpen ? chatWidth || undefined : undefined}
          actions={
            <>
              {chatOpen ? null : (
                <IconButton
                  label={t('flow.showChat')}
                  aria-expanded={chatOpen}
                  onClick={() => setChatOpen(true)}
                >
                  <Icon name="chat" />
                </IconButton>
              )}
              {uncommitted ? (
                <Button
                  variant="primary"
                  size="sm"
                  loading={updateFlow.isPending}
                  onClick={saveUncommitted}
                >
                  {t('flow.draftSave')}
                </Button>
              ) : null}
            </>
          }
        />
        <div className={styles.workspace}>
          <SplitPane
            startMinToken="--size-flow-view-min"
            endMinToken="--size-flow-chat-min"
            defaultEndToken="--size-flow-chat"
            storageKey="tacker.flow.chatWidth"
            handleLabel={t('flow.resizeChat')}
            compact="split"
            endOpen={chatOpen}
            onEndSizeChange={setChatWidth}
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
                    ((layer === 'data' && !dataSettings.entity) ||
                      (layer === 'visualization' &&
                        !(visualizationSettings.description || visualizationSettings.schema))) &&
                      styles.viewBodyEmpty,
                  )}
                >
                  {layer === 'data' ? (
                    <FlowDataLayer flow={previewFlow ?? flow} />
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
              <section className={cx(styles.chat, styles.chatSplit)}>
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
                      <>
                        <IconButton
                          label={t('home.newChat')}
                          size="sm"
                          onClick={onNewChat}
                          disabled={busy}
                        >
                          <Icon name="plus" size="sm" />
                        </IconButton>
                        <IconButton
                          label={t('flow.hideChat')}
                          size="sm"
                          onClick={() => setChatOpen(false)}
                        >
                          <Icon name="close" size="sm" />
                        </IconButton>
                      </>
                    }
                  />
                </div>
                {showThread ? (
                  <MessageThread>
                    {messages.map((message, index) => {
                      const next = messages[index + 1];
                      const canceled =
                        message.role === 'user' &&
                        (Boolean(message.canceled) ||
                          next?.role === 'user' ||
                          (!next && !chat.isPending && !pendingText));
                      return (
                        <Message
                          key={message.id}
                          role={message.role}
                          thinking={message.thinking}
                          canceled={canceled}
                          canceledLabel={t('flow.canceled')}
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
                      );
                    })}
                    {uncommitted && !chat.isPending ? (
                      <ChatDraftCard
                        title={t('flow.draftTitle')}
                        saveLabel={t('flow.draftSave')}
                        discardLabel={t('flow.draftDiscard')}
                        saving={updateFlow.isPending}
                        onSave={saveUncommitted}
                        onDiscard={discardUncommitted}
                      />
                    ) : null}
                    {pendingText ? (
                      <Message
                        role="user"
                        canceled={Boolean(stoppedText) && !chat.isPending}
                        canceledLabel={t('flow.canceled')}
                      >
                        {pendingText}
                      </Message>
                    ) : null}
                    {chat.isPending ? (
                      <Message
                        role="assistant"
                        pending
                        thinking={chat.live.thinking || null}
                        thinkingLabel={liveThinkingLabel(chat.live, t)}
                        thinkingLabels={chat.live.thinking ? undefined : thinkingPhrases(t)}
                      >
                        {chat.live.text}
                      </Message>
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
                  pending={chat.isPending}
                  dictation={dictationTarget(
                    catalog.data?.items ?? [],
                    activeConnectionId,
                    activeModel,
                  )}
                  onStop={() => {
                    setStoppedText(chat.variables?.content ?? null);
                    chat.abort();
                  }}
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
                            selected={item.connection!.id === activeConnectionId}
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
                  model={
                    connected.length > 0 ? (
                      <Menu
                        inline
                        placement="up"
                        scroll
                        disabled={busy || models.length === 0}
                        trigger={
                          <button
                            type="button"
                            className={styles.agentPick}
                            disabled={busy || models.length === 0}
                            aria-label={`${t('flow.modelSelect')}: ${activeModelLabel}`}
                          >
                            <span>{activeModelLabel}</span>
                            <Icon name="chevronDown" size="sm" />
                          </button>
                        }
                      >
                        {models.map((item) => (
                          <MenuItem
                            key={item.id}
                            selected={item.id === activeModel}
                            onClick={() => {
                              setPickedModel(item.id);
                              if (activeConnectionId) {
                                writeStoredAgentModel(activeConnectionId, item.id);
                              }
                            }}
                          >
                            {item.label}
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
