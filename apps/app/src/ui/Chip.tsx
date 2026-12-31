import type { ReactNode } from 'react';
import { cx } from './cx';
import { Icon } from './Icon';
import styles from './Chip.module.css';

export function Chip({
  children,
  selected,
  disabled,
  onClick,
  onRemove,
  removeLabel,
  leading,
  className,
}: {
  children: ReactNode;
  selected?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  onRemove?: () => void;
  removeLabel?: string;
  leading?: ReactNode;
  className?: string;
}) {
  const content = (
    <>
      {leading}
      <span className={styles.label}>{children}</span>
      {onRemove ? (
        <button
          type="button"
          className={styles.remove}
          aria-label={removeLabel}
          disabled={disabled}
          onClick={(event) => {
            event.stopPropagation();
            onRemove();
          }}
        >
          <Icon name="close" size="sm" />
        </button>
      ) : null}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        className={cx(styles.chip, selected && styles.selected, className)}
        disabled={disabled}
        onClick={onClick}
      >
        {content}
      </button>
    );
  }

  return <span className={cx(styles.chip, selected && styles.selected, className)}>{content}</span>;
}
