import { Navigate, Outlet, useLocation } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Center, Spinner, Text } from '../ui';
import { useMe } from './useMe';

export function RequireAuth() {
  const { t } = useTranslation();
  const location = useLocation();
  const me = useMe();

  if (me.isPending) {
    return (
      <Center>
        <Spinner />
        <Text tone="muted">{t('common.loadingEllipsis')}</Text>
      </Center>
    );
  }
  if (me.isError) {
    return (
      <Center>
        <Text tone="danger">{t('auth.serverUnreachable')}</Text>
      </Center>
    );
  }
  if (!me.data) {
    const returnTo = location.pathname + location.search;
    return <Navigate to={`/login?returnTo=${encodeURIComponent(returnTo)}`} replace />;
  }
  return <Outlet />;
}
