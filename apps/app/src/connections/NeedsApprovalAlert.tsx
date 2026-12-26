import { useTranslation } from 'react-i18next';
import { Alert, Button } from '../ui';

export function NeedsApprovalAlert({ onApprove }: { onApprove: () => void }) {
  const { t } = useTranslation();
  return (
    <Alert>
      {t('tasks.needsApproval')}{' '}
      <Button size="sm" onClick={onApprove}>
        {t('tasks.approve')}
      </Button>
    </Alert>
  );
}
