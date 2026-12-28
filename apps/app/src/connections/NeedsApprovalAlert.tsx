import { useTranslation } from 'react-i18next';
import { Alert, Button } from '../ui';

export function NeedsApprovalAlert({
  onApprove,
  message,
}: {
  onApprove: () => void;
  message?: string;
}) {
  const { t } = useTranslation();
  return (
    <Alert>
      {message ?? t('tasks.needsApproval')}{' '}
      <Button size="sm" onClick={onApprove}>
        {t('tasks.approve')}
      </Button>
    </Alert>
  );
}
