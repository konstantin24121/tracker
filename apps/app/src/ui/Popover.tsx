import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import styles from './Popover.module.css';

export function Popover({
  trigger,
  children,
  align = 'end',
}: {
  trigger: ReactNode;
  children: ReactNode;
  align?: 'start' | 'end';
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState({ top: 0, left: 0 });

  useLayoutEffect(() => {
    if (!open) return;
    const update = () => {
      const triggerBox = wrapRef.current?.getBoundingClientRect();
      const panelBox = panelRef.current?.getBoundingClientRect();
      if (!triggerBox) return;
      const width = panelBox?.width ?? 0;
      const gap = Number.parseFloat(
        getComputedStyle(document.documentElement).getPropertyValue('--space-3'),
      );
      const top = triggerBox.bottom + (Number.isFinite(gap) ? gap : 0);
      const left = align === 'end' ? triggerBox.right - width : triggerBox.left;
      const maxLeft = window.innerWidth - width - (Number.isFinite(gap) ? gap : 0);
      setCoords({
        top,
        left: Math.max(Number.isFinite(gap) ? gap : 0, Math.min(left, maxLeft)),
      });
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open, align]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      const target = event.target as Node;
      if (wrapRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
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
    <div className={styles.wrap} ref={wrapRef}>
      <div className={styles.trigger} onClick={() => setOpen((value) => !value)}>
        {trigger}
      </div>
      {open
        ? createPortal(
            <div
              className={styles.panel}
              role="dialog"
              ref={panelRef}
              style={{ top: coords.top, left: coords.left }}
            >
              {children}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
