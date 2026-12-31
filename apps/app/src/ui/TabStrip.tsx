import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cx } from './cx';
import { Icon } from './Icon';
import styles from './TabStrip.module.css';

export function TabStrip({
  items,
  value,
  onChange,
  onClose,
  closeLabel,
  actions,
}: {
  items: Array<{ id: string; label: string; icon?: ReactNode }>;
  value: string;
  onChange: (id: string) => void;
  onClose?: (id: string) => void;
  closeLabel?: string;
  actions?: ReactNode;
}) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [fadeStart, setFadeStart] = useState(false);
  const [fadeEnd, setFadeEnd] = useState(false);

  const updateFade = () => {
    const node = scrollerRef.current;
    if (!node) return;
    const max = node.scrollWidth - node.clientWidth;
    setFadeStart(node.scrollLeft > 1);
    setFadeEnd(max - node.scrollLeft > 1);
  };

  useEffect(() => {
    const scroller = scrollerRef.current;
    const viewport = viewportRef.current;
    if (!scroller || !viewport) return;
    updateFade();
    const observer = new ResizeObserver(updateFade);
    observer.observe(scroller);
    observer.observe(viewport);
    const onScroll = () => updateFade();
    const onWheel = (event: WheelEvent) => {
      if (scroller.scrollWidth <= scroller.clientWidth) return;
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      event.preventDefault();
      scroller.scrollLeft += event.deltaY;
    };
    scroller.addEventListener('scroll', onScroll);
    scroller.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      observer.disconnect();
      scroller.removeEventListener('scroll', onScroll);
      scroller.removeEventListener('wheel', onWheel);
    };
  }, [items.length]);

  useEffect(() => {
    const node = scrollerRef.current;
    const active = node?.querySelector<HTMLElement>('[aria-selected="true"]');
    active?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
    updateFade();
  }, [value, items.length]);

  return (
    <div className={styles.strip}>
      <div
        ref={viewportRef}
        className={cx(styles.viewport, fadeStart && styles.fadeStart, fadeEnd && styles.fadeEnd)}
      >
        <div ref={scrollerRef} className={styles.scroller} role="tablist">
          {items.map((item) => (
            <div
              key={item.id}
              className={cx(
                styles.tab,
                item.id === value && styles.active,
                onClose && styles.closable,
              )}
            >
              <button
                type="button"
                role="tab"
                aria-selected={item.id === value}
                className={styles.label}
                title={item.label}
                onClick={() => onChange(item.id)}
              >
                {item.icon}
                <span className={styles.text}>{item.label}</span>
              </button>
              {onClose ? (
                <button
                  type="button"
                  className={styles.close}
                  aria-label={closeLabel ?? 'Close'}
                  onClick={(event) => {
                    event.stopPropagation();
                    onClose(item.id);
                  }}
                >
                  <Icon name="close" size="sm" />
                </button>
              ) : null}
            </div>
          ))}
        </div>
      </div>
      {actions ? <div className={styles.actions}>{actions}</div> : null}
    </div>
  );
}
