import { useEffect, useRef, useState, type ReactNode } from 'react';
import styles from './Popover.module.css';

export function Popover({ trigger, children }: { trigger: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className={styles.wrap} ref={ref}>
      <div className={styles.trigger} onClick={() => setOpen((value) => !value)}>
        {trigger}
      </div>
      {open ? (
        <div className={styles.panel} role="dialog">
          {children}
        </div>
      ) : null}
    </div>
  );
}
