import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import type { AgentKind } from '@tacker/shared';
import { ApiError } from '../api/client';
import {
  useAgentChat,
  useAgentsCatalog,
  useCurrentConversation,
  useResetConversation,
} from '../agents/useAgents';
import { useMe } from '../auth/useMe';
import {
  AgentIcon,
  Alert,
  AppContent,
  Button,
  Composer,
  EmptyState,
  Message,
  MessageThread,
  Select,
  Spinner,
  Stack,
  TopBar,
} from '../ui';

export function HomePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { data: user } = useMe();
  const catalog = useAgentsCatalog();
  const conversationQuery = useCurrentConversation();
  const chat = useAgentChat();
  const reset = useResetConversation();
  const connected = useMemo(
    () =>
      (catalog.data?.items ?? []).filter(
        (item) => item.connection?.status === 'active' && item.connection,
      ),
    [catalog.data],
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const storedConversation = conversationQuery.data?.conversation ?? null;
  const conversation =
    storedConversation && (!selectedId || storedConversation.connectionId === selectedId)
      ? storedConversation
      : null;
  const activeConnectionId =
    selectedId ?? conversation?.connectionId ?? connected[0]?.connection?.id ?? null;
  const activeKind: AgentKind | null =
    connected.find((item) => item.connection?.id === activeConnectionId)?.kind ??
    conversation?.kind ??
    null;

  if (!user) return null;

  const pendingText = chat.isPending ? chat.variables?.content : null;
  const messages = conversation?.messages ?? [];
  const chatError =
    chat.error instanceof ApiError && chat.error.code === 'AGENT_NOT_CONNECTED'
      ? t('home.agentNeedConnect')
      : chat.error instanceof ApiError && chat.error.code === 'INVALID_CREDENTIALS'
        ? t('home.agentInvalidToken')
        : chat.isError
          ? t('home.agentFailed')
          : null;

  const onSubmit = (value: string) => {
    if (!activeConnectionId) {
      navigate('/agents');
      return;
    }
    chat.mutate({
      content: value,
      connectionId: activeConnectionId,
      ...(conversation && conversation.connectionId === activeConnectionId
        ? { conversationId: conversation.id }
        : {}),
    });
  };

  return (
    <>
      <TopBar
        title={t('home.section.flows')}
        actions={
          connected.length > 0 ? (
            <Stack direction="row" gap={4} align="center">
              {activeKind ? <AgentIcon kind={activeKind} size="sm" /> : null}
              <Select
                value={activeConnectionId ?? ''}
                onChange={(event) => setSelectedId(event.target.value)}
                aria-label={t('home.agentSelect')}
              >
                {connected.map((item) => (
                  <option key={item.connection!.id} value={item.connection!.id}>
                    {item.kind === 'claude'
                      ? t('agent.claude')
                      : item.kind === 'cursor'
                        ? t('agent.cursor')
                        : t('agent.openai')}
                  </option>
                ))}
              </Select>
              {messages.length > 0 ? (
                <Button size="sm" onClick={() => reset.mutate()} disabled={reset.isPending}>
                  {t('home.newChat')}
                </Button>
              ) : null}
            </Stack>
          ) : null
        }
      />
      <AppContent>
        {catalog.isPending || conversationQuery.isPending ? <Spinner /> : null}
        {chatError ? <Alert tone="danger">{chatError}</Alert> : null}
        {messages.length > 0 || pendingText ? (
          <MessageThread>
            {messages.map((message) => (
              <Message key={message.id} role={message.role}>
                {message.content}
              </Message>
            ))}
            {pendingText ? <Message role="user">{pendingText}</Message> : null}
            {chat.isPending ? <Message role="assistant">{t('home.agentThinking')}</Message> : null}
          </MessageThread>
        ) : (
          <Stack grow align="center">
            <EmptyState
              icon="spark"
              title={t('home.flowsGreeting', { name: user.name })}
              description={
                connected.length > 0 ? t('home.flowsEmptyDescription') : t('home.agentNeedConnect')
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
      </AppContent>
      <Composer
        placeholder={t('home.composerPlaceholder')}
        hint={connected.length > 0 ? t('home.composerHint') : t('home.composerNeedAgent')}
        disabled={chat.isPending || catalog.isPending}
        onSubmit={onSubmit}
      />
    </>
  );
}
