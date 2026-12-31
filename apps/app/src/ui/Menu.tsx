import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cx } from './cx';
import styles from './Menu.module.css';

export function Menu({
  trigger,
  children,
  placement = 'down',
  inline = false,
  align = 'start',
  disabled = false,
}: {
  trigger: ReactNode;
  children: ReactNode;
  placement?: 'up' | 'down';
  inline?: boolean;
  align?: 'start' | 'end';
  disabled?: boolean;
}) {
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
    <div className={cx(styles.wrap, inline && styles.inline)} ref={ref}>
      <div
        className={styles.trigger}
        onClick={() => {
          if (disabled) return;
          setOpen((value) => !value);
        }}
      >
        {trigger}
      </div>
      {open && !disabled ? (
        <div
          className={cx(styles.menu, styles[placement], align === 'end' && styles.end)}
          role="menu"
          onClick={() => setOpen(false)}
        >
          {children}
        </div>
      ) : null}
    </div>
  );
}

export function MenuItem({
  children,
  onClick,
  tone = 'default',
  icon,
}: {
  children: ReactNode;
  onClick?: () => void;
  tone?: 'default' | 'danger';
  icon?: ReactNode;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      className={cx(styles.item, tone === 'danger' && styles.danger)}
      onClick={onClick}
    >
      {icon}
      {children}
    </button>
  );
}

export function MenuLabel({ children }: { children: ReactNode }) {
  return <div className={styles.label}>{children}</div>;
}

export function MenuSeparator() {
  return <div className={styles.separator} role="separator" />;
}
