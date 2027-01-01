import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { cx } from './cx';
import styles from './SplitPane.module.css';

function readTokenPx(name: string): number {
  return Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name));
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function SplitPane({
  start,
  end,
  startMinToken,
  endMinToken,
  defaultEndToken,
  storageKey,
  handleLabel,
  compact = 'stack',
  overlayOpen = true,
  endOpen = true,
  onEndSizeChange,
  onStackedChange,
}: {
  start: ReactNode;
  end: ReactNode;
  startMinToken: string;
  endMinToken: string;
  defaultEndToken: string;
  storageKey?: string;
  handleLabel: string;
  compact?: 'stack' | 'overlay' | 'split';
  overlayOpen?: boolean;
  endOpen?: boolean;
  onEndSizeChange?: (size: number) => void;
  onStackedChange?: (stacked: boolean) => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [endSize, setEndSize] = useState(() => {
    if (typeof window === 'undefined') return 0;
    const stored = storageKey ? Number(sessionStorage.getItem(storageKey)) : Number.NaN;
    return Number.isFinite(stored) && stored > 0 ? stored : readTokenPx(defaultEndToken);
  });
  const [stacked, setStacked] = useState(false);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ startX: number; startSize: number } | null>(null);

  const limits = () => {
    const endMin = readTokenPx(endMinToken);
    const handle = readTokenPx('--size-split-handle');
    const width = rootRef.current?.getBoundingClientRect().width ?? 0;
    const preferredStartMin = readTokenPx(startMinToken);
    const startMin =
      compact === 'split' && width > 0 && width < preferredStartMin + endMin + handle
        ? 0
        : preferredStartMin;
    return { startMin, endMin, handle, width };
  };

  const applySize = (next: number) => {
    const { startMin, endMin, handle, width } = limits();
    const maxEnd = Math.max(endMin, width - startMin - handle);
    const size = clamp(next, endMin, maxEnd);
    setEndSize(size);
    onEndSizeChange?.(size);
    if (storageKey) sessionStorage.setItem(storageKey, String(size));
  };

  useEffect(() => {
    const node = rootRef.current;
    if (!node) return;
    const sync = () => {
      const { startMin, endMin, handle, width } = limits();
      const nextStacked = compact !== 'split' && width > 0 && width < startMin + endMin + handle;
      setStacked(nextStacked);
      onStackedChange?.(nextStacked);
      setEndSize((current) => {
        const maxEnd = Math.max(endMin, width - startMin - handle);
        return clamp(current || readTokenPx(defaultEndToken), endMin, maxEnd);
      });
    };
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(node);
    return () => observer.disconnect();
  }, [
    compact,
    defaultEndToken,
    endMinToken,
    onEndSizeChange,
    onStackedChange,
    startMinToken,
    storageKey,
  ]);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { startX: event.clientX, startSize: endSize };
    setDragging(true);
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    applySize(drag.current.startSize + (drag.current.startX - event.clientX));
  };

  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    drag.current = null;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = readTokenPx('--space-7');
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      applySize(endSize + step);
    }
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      applySize(endSize - step);
    }
  };

  useEffect(() => {
    onEndSizeChange?.(endSize);
    if (storageKey && endSize > 0) sessionStorage.setItem(storageKey, String(endSize));
  }, [endSize, onEndSizeChange, storageKey]);

  const overlay = stacked && compact === 'overlay';
  const showHandle = endOpen && !stacked;

  return (
    <div
      ref={rootRef}
      className={cx(
        styles.pane,
        stacked && compact === 'stack' && styles.stacked,
        compact === 'split' && styles.split,
        overlay && styles.overlay,
        overlay && overlayOpen && styles.overlayOpen,
        !endOpen && styles.endClosed,
        dragging && styles.dragging,
      )}
      style={
        {
          '--split-end': `${endSize}px`,
          '--split-start-min': `var(${startMinToken})`,
          '--split-end-min': `var(${endMinToken})`,
        } as CSSProperties
      }
    >
      <div className={styles.start}>{start}</div>
      {showHandle ? (
        <div
          className={styles.handle}
          role="separator"
          aria-orientation="vertical"
          aria-label={handleLabel}
          aria-valuenow={Math.round(endSize)}
          tabIndex={0}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onKeyDown={onKeyDown}
        />
      ) : null}
      <div className={cx(styles.end, !endOpen && styles.endHidden)}>{end}</div>
    </div>
  );
}
