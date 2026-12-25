import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cx } from './cx';
import { SidebarUiContext } from './sidebarUi';
import styles from './AppShell.module.css';

const COMPACT_QUERY = '(max-width: 960px)';

function readDurationMs(name: string): number {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  if (raw.endsWith('ms')) return Number.parseFloat(raw);
  if (raw.endsWith('s')) return Number.parseFloat(raw) * 1000;
  return 0;
}

export function AppShell({
  sidebar,
  panel,
  children,
}: {
  sidebar: ReactNode;
  panel?: ReactNode;
  children: ReactNode;
}) {
  const [compact, setCompact] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia(COMPACT_QUERY).matches : false,
  );
  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const closeTimer = useRef<number | null>(null);

  useEffect(() => {
    const media = window.matchMedia(COMPACT_QUERY);
    const sync = () => {
      const next = media.matches;
      setCompact(next);
      if (!next) {
        setHovered(false);
        setPinned(false);
      }
    };
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    return () => {
      if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
    };
  }, []);

  const clearCloseTimer = () => {
    if (closeTimer.current !== null) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  };

  const openSidebar = () => {
    clearCloseTimer();
    setHovered(true);
  };

  const scheduleClose = () => {
    clearCloseTimer();
    closeTimer.current = window.setTimeout(() => {
      setHovered(false);
      closeTimer.current = null;
    }, readDurationMs('--duration-normal'));
  };

  const open = compact ? hovered || pinned : !collapsed;
  const docked = !compact && open;

  return (
    <SidebarUiContext.Provider
      value={{
        compact,
        open,
        pinned,
        onToggleEnter: compact ? openSidebar : () => undefined,
        onToggleLeave: compact ? scheduleClose : () => undefined,
        onSidebarEnter: compact ? openSidebar : () => undefined,
        onSidebarLeave: compact ? scheduleClose : () => undefined,
        onToggleClick: () => {
          if (compact) setPinned((value) => !value);
          else setCollapsed((value) => !value);
        },
      }}
    >
      <div className={cx(styles.shell, docked && styles.shellDocked)}>
        <div
          className={cx(
            styles.sidebarSlot,
            compact && styles.sidebarCompact,
            open && styles.sidebarOpen,
          )}
          onMouseEnter={compact ? openSidebar : undefined}
          onMouseLeave={compact ? scheduleClose : undefined}
        >
          {sidebar}
        </div>
        <div className={styles.main}>{children}</div>
        {panel}
      </div>
    </SidebarUiContext.Provider>
  );
}

export function AppContent({ children }: { children: ReactNode }) {
  return <div className={styles.content}>{children}</div>;
}
