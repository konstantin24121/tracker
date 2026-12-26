import { cx } from './cx';
import { Icon } from './Icon';
import { Spinner } from './Spinner';
import { StatusDot } from './StatusDot';
import styles from './StatusMark.module.css';

export function StatusMark({
  state,
  label,
}: {
  state: 'done' | 'active' | 'pending' | 'failed';
  label: string;
}) {
  return (
    <span
      className={cx(
        styles.mark,
        state === 'done' && styles.done,
        state === 'failed' && styles.failed,
      )}
      title={label}
    >
      {state === 'active' ? (
        <Spinner label={label} />
      ) : state === 'done' ? (
        <Icon name="check" size="lg" />
      ) : state === 'failed' ? (
        <Icon name="alert" size="lg" />
      ) : (
        <StatusDot />
      )}
    </span>
  );
}
