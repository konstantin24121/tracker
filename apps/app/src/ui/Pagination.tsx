import { Icon } from './Icon';
import { IconButton } from './IconButton';
import styles from './Pagination.module.css';

export function Pagination({
  page,
  pageCount,
  onChange,
  previousLabel,
  nextLabel,
}: {
  page: number;
  pageCount: number;
  onChange: (page: number) => void;
  previousLabel: string;
  nextLabel: string;
}) {
  const safeCount = Math.max(1, pageCount);
  const current = Math.min(Math.max(1, page), safeCount);

  return (
    <div className={styles.pagination}>
      <IconButton
        label={previousLabel}
        size="sm"
        disabled={current <= 1}
        onClick={() => onChange(current - 1)}
      >
        <Icon name="chevronLeft" size="sm" />
      </IconButton>
      <span className={styles.label}>
        {current} / {safeCount}
      </span>
      <IconButton
        label={nextLabel}
        size="sm"
        disabled={current >= safeCount}
        onClick={() => onChange(current + 1)}
      >
        <Icon name="chevronRight" size="sm" />
      </IconButton>
    </div>
  );
}
