import { useId, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import styles from './Tooltip.module.css';

export function Tooltip({ content, children }: { content: ReactNode; children: ReactNode }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0 });

  const show = (target: HTMLElement) => {
    const box = target.getBoundingClientRect();
    setCoords({ top: box.top, left: box.left + box.width / 2 });
    setOpen(true);
  };

  return (
    <span
      className={styles.wrap}
      onMouseEnter={(event) => show(event.currentTarget)}
      onMouseLeave={() => setOpen(false)}
      onFocus={(event) => show(event.currentTarget)}
      onBlur={() => setOpen(false)}
    >
      <span aria-describedby={open ? id : undefined}>{children}</span>
      {open
        ? createPortal(
            <span
              id={id}
              role="tooltip"
              className={styles.tip}
              style={{ top: coords.top, left: coords.left }}
            >
              {content}
            </span>,
            document.body,
          )
        : null}
    </span>
  );
}
