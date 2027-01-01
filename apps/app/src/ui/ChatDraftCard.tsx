import { Button } from './Button';
import { Card } from './Card';
import { Text } from './Text';
import styles from './ChatDraftCard.module.css';

export function ChatDraftCard({
  title,
  saveLabel,
  discardLabel,
  saving,
  onSave,
  onDiscard,
}: {
  title: string;
  saveLabel: string;
  discardLabel: string;
  saving?: boolean;
  onSave: () => void;
  onDiscard: () => void;
}) {
  return (
    <Card compact className={styles.card}>
      <div className={styles.row}>
        <Text size="sm" weight="medium" className={styles.title}>
          {title}
        </Text>
        <div className={styles.actions}>
          <Button variant="primary" size="sm" loading={saving} onClick={onSave}>
            {saveLabel}
          </Button>
          <Button variant="ghost" size="sm" disabled={saving} onClick={onDiscard}>
            {discardLabel}
          </Button>
        </div>
      </div>
    </Card>
  );
}
