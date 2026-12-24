import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMe } from '../auth/useMe';
import { AppContent, Composer, EmptyState, Message, MessageThread, Stack, TopBar } from '../ui';

export function HomePage() {
  const { t } = useTranslation();
  const { data: user } = useMe();
  const [drafts, setDrafts] = useState<string[]>([]);

  if (!user) return null;

  return (
    <>
      <TopBar title={t('home.section.flows')} />
      <AppContent>
        {drafts.length > 0 ? (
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
            <EmptyState
              icon="spark"
              title={t('home.flowsGreeting', { name: user.name })}
              description={t('home.flowsEmptyDescription')}
            />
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
