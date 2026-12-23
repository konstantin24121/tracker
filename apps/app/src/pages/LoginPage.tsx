import { Navigate, useSearchParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { ApiRoutes, AuthErrorCode } from '@tacker/shared';
import { useMe } from '../auth/useMe';
import type { DictionaryKey } from '../locale/dictionary.en.js';
import { Alert, Button, Divider, Icon, Input, LoginCard, LoginLayout, Text } from '../ui';

const errorKeys: Record<AuthErrorCode, DictionaryKey> = {
  oauth_denied: 'login.error.oauth_denied',
  oauth_state_mismatch: 'login.error.oauth_state_mismatch',
  oauth_exchange_failed: 'login.error.oauth_exchange_failed',
  email_not_verified: 'login.error.email_not_verified',
  email_domain_not_allowed: 'login.error.email_domain_not_allowed',
  oauth_not_configured: 'login.error.oauth_not_configured',
};

export function LoginPage() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const me = useMe();
  const rawReturnTo = params.get('returnTo') ?? '/';
  const returnTo = rawReturnTo.startsWith('/') && !rawReturnTo.startsWith('//') ? rawReturnTo : '/';
  const errorCode = AuthErrorCode.safeParse(params.get('authError'));

  if (me.data) return <Navigate to={returnTo} replace />;

  const startUrl = `${ApiRoutes.auth.googleStart}?${new URLSearchParams({ returnTo })}`;

  return (
    <LoginLayout
      title={t('login.title')}
      subtitle={t('login.subtitle')}
      footer={
        <Button variant="soft" size="lg" pill disabled icon={<Icon name="download" />}>
          {t('login.downloadDesktop')}
        </Button>
      }
    >
      {errorCode.success ? <Alert tone="danger">{t(errorKeys[errorCode.data])}</Alert> : null}
      <LoginCard
        note={
          <Text size="sm" tone="faint">
            {t('login.privacy')}
          </Text>
        }
      >
        <Button href={startUrl} variant="soft" size="xl" fullWidth icon={<Icon name="google" />}>
          {t('login.google')}
        </Button>
        <Button variant="soft" size="xl" fullWidth disabled icon={<Icon name="apple" />}>
          {t('login.apple')}
        </Button>
        <Divider label={t('login.or')} />
        <Input
          type="email"
          size="xl"
          disabled
          placeholder={t('login.emailPlaceholder')}
          autoComplete="email"
        />
        <Button variant="contrast" size="xl" fullWidth disabled>
          {t('login.email')}
        </Button>
      </LoginCard>
    </LoginLayout>
  );
}
