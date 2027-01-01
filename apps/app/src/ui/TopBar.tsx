import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { cx } from './cx';
import { Icon } from './Icon';
import { IconButton } from './IconButton';
import { useSidebarUi } from './sidebarUi';
import styles from './TopBar.module.css';

export function TopBar({
  title,
  leading,
  center,
  actions,
  endInset,
}: {
  title: ReactNode;
  leading?: ReactNode;
  center?: ReactNode;
  actions?: ReactNode;
  endInset?: number;
}) {
  const { t } = useTranslation();
  const sidebarUi = useSidebarUi();
  const sidebarOpen = Boolean(sidebarUi?.open);
  const sidebarLockedOpen = Boolean(sidebarUi?.open && !sidebarUi.compact);
  const barRef = useRef<HTMLElement>(null);
  const navRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const bar = barRef.current;
    const nav = navRef.current;
    if (!bar || !nav) return;

    const sync = () => {
      const chrome = nav.parentElement;
      if (!chrome) return;
      const chromeStyle = getComputedStyle(chrome);
      const pad =
        Number.parseFloat(chromeStyle.paddingLeft) + Number.parseFloat(chromeStyle.paddingRight);
      const border = Number.parseFloat(chromeStyle.borderRightWidth);
      bar.style.setProperty('--chrome-closed', `${nav.offsetWidth + pad + border}px`);
    };

    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(nav);
    return () => observer.disconnect();
  }, [sidebarUi]);

  return (
    <header
      ref={barRef}
      className={cx(
        styles.bar,
        sidebarOpen && styles.barOpen,
        Boolean(endInset) && styles.barInset,
      )}
      style={endInset ? { right: endInset } : undefined}
    >
      <div className={styles.chrome}>
        <div ref={navRef} className={styles.nav}>
          {sidebarUi ? (
            <IconButton
              label={sidebarLockedOpen ? t('home.hideSidebar') : t('home.showSidebar')}
              aria-expanded={sidebarUi.open}
              onMouseEnter={sidebarUi.onToggleEnter}
              onMouseLeave={sidebarUi.onToggleLeave}
              onClick={sidebarUi.onToggleClick}
            >
              <Icon name="panel" />
            </IconButton>
          ) : null}
        </div>
      </div>
      <div className={styles.pageHead}>
        <div className={styles.heading}>
          {leading ? <div className={styles.nav}>{leading}</div> : null}
          {typeof title === 'string' ? (
            <h1 className={styles.title}>{title}</h1>
          ) : (
            <div className={styles.title}>{title}</div>
          )}
        </div>
        {center ? <div className={styles.center}>{center}</div> : null}
        {actions ? <div className={styles.actions}>{actions}</div> : null}
      </div>
    </header>
  );
}
