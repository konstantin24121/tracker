import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router';
import { useMe } from '../auth/useMe';
import type { DictionaryKey } from '../locale/dictionary.en.js';
import { AppContent, Composer, EmptyState, Message, MessageThread, Stack, TopBar } from '../ui';

type Section = 'flows' | 'tasks';

const sectionTitleKey: Record<Section, DictionaryKey> = {
  flows: 'home.section.flows',
  tasks: 'home.section.tasks',
};

export function HomePage() {
  const { t } = useTranslation();
  const { data: user } = useMe();
  const location = useLocation();
  const section: Section = location.pathname.startsWith('/tasks') ? 'tasks' : 'flows';
  const [drafts, setDrafts] = useState<string[]>([]);

  if (!user) return null;

  return (
    <>
      <TopBar title={t(sectionTitleKey[section])} />
      <AppContent>
        {section === 'flows' && drafts.length > 0 ? (
          <MessageThread>
            {drafts.map((draft, index) => (
              <Message key={`${draft}-${index}`} role="user">
                {draft}
              </Message>
            ))}
            <Message role="assistant">{t('home.agentPlaceholder')}</Message>
          </MessageThread>
        ) : (
          <Stack grow align="center">
            {section === 'flows' ? (
              <EmptyState
                icon="spark"
                title={t('home.flowsGreeting', { name: user.name })}
                description={t('home.flowsEmptyDescription')}
              />
            ) : (
              <EmptyState
                icon="board"
                title={t('home.tasksEmptyTitle')}
                description={t('home.tasksEmptyDescription')}
              />
            )}
          </Stack>
        )}
      </AppContent>
      <Composer
        placeholder={t('home.composerPlaceholder')}
        hint={t('home.composerHint')}
        onSubmit={(value) => setDrafts((current) => [...current, value])}
      />
    </>
  );
}
