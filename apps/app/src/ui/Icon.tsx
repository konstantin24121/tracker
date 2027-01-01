import type { ReactNode } from 'react';
import { cx } from './cx';
import styles from './Icon.module.css';

export type IconName =
  | 'plus'
  | 'search'
  | 'folder'
  | 'list'
  | 'plug'
  | 'settings'
  | 'logout'
  | 'chevronDown'
  | 'chevronRight'
  | 'chevronLeft'
  | 'more'
  | 'send'
  | 'close'
  | 'check'
  | 'alert'
  | 'menu'
  | 'panel'
  | 'chat'
  | 'board'
  | 'user'
  | 'spark'
  | 'bell'
  | 'shield'
  | 'sliders'
  | 'google'
  | 'apple'
  | 'download'
  | 'sync'
  | 'calendar'
  | 'clock'
  | 'chevronUp'
  | 'filter'
  | 'tag'
  | 'flag'
  | 'paperclip'
  | 'link'
  | 'trash'
  | 'edit'
  | 'info'
  | 'warning'
  | 'columns'
  | 'grip'
  | 'eye'
  | 'copy'
  | 'minus'
  | 'inbox'
  | 'layout'
  | 'mic'
  | 'stop';

export type IconSize = 'sm' | 'md' | 'lg';

const stroke = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.6,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

const paths: Record<Exclude<IconName, 'google'>, ReactNode> = {
  plus: (
    <>
      <path d="M8 3.5v9" {...stroke} />
      <path d="M3.5 8h9" {...stroke} />
    </>
  ),
  search: (
    <>
      <circle cx="7.2" cy="7.2" r="3.4" {...stroke} />
      <path d="M10 10.2 13 13.2" {...stroke} />
    </>
  ),
  folder: (
    <path
      d="M2.5 5.2c0-.7.5-1.2 1.2-1.2h2.4l1.2 1.3h5c.7 0 1.2.5 1.2 1.2v5.3c0 .7-.5 1.2-1.2 1.2H3.7c-.7 0-1.2-.5-1.2-1.2V5.2Z"
      {...stroke}
    />
  ),
  list: (
    <>
      <path d="M5.5 4.5h8" {...stroke} />
      <path d="M5.5 8h8" {...stroke} />
      <path d="M5.5 11.5h8" {...stroke} />
      <path d="M3 4.5h.01" {...stroke} />
      <path d="M3 8h.01" {...stroke} />
      <path d="M3 11.5h.01" {...stroke} />
    </>
  ),
  plug: (
    <>
      <path d="M6 2.8v2.4" {...stroke} />
      <path d="M10 2.8v2.4" {...stroke} />
      <path d="M4.8 5.2h6.4v2.2c0 1.8-1.4 3.2-3.2 3.2S4.8 9.2 4.8 7.4V5.2Z" {...stroke} />
      <path d="M8 10.6v2.6" {...stroke} />
    </>
  ),
  settings: (
    <>
      <circle cx="8" cy="8" r="2.1" {...stroke} />
      <path
        d="M8 2.6v1.3M8 12.1v1.3M2.6 8h1.3M12.1 8h1.3M4.1 4.1l.9.9M11 11l.9.9M11.9 4.1l-.9.9M5 11l-.9.9"
        {...stroke}
      />
    </>
  ),
  logout: (
    <>
      <path d="M6.5 3.2H4.2c-.7 0-1.2.5-1.2 1.2v7.2c0 .7.5 1.2 1.2 1.2h2.3" {...stroke} />
      <path d="M7.2 8h6.2" {...stroke} />
      <path d="M11.2 5.8 13.4 8l-2.2 2.2" {...stroke} />
    </>
  ),
  chevronDown: <path d="M4 6.2 8 10.2 12 6.2" {...stroke} />,
  chevronRight: <path d="M6.2 4 10.2 8 6.2 12" {...stroke} />,
  chevronLeft: <path d="M9.8 4 5.8 8 9.8 12" {...stroke} />,
  more: (
    <>
      <circle cx="4" cy="8" r="0.9" fill="currentColor" />
      <circle cx="8" cy="8" r="0.9" fill="currentColor" />
      <circle cx="12" cy="8" r="0.9" fill="currentColor" />
    </>
  ),
  send: (
    <>
      <path d="M8 12.4V3.8" {...stroke} />
      <path d="M4.6 7.2 8 3.8l3.4 3.4" {...stroke} />
    </>
  ),
  close: (
    <>
      <path d="M4.2 4.2 11.8 11.8" {...stroke} />
      <path d="M11.8 4.2 4.2 11.8" {...stroke} />
    </>
  ),
  check: <path d="M3.6 8.2 6.6 11.2 12.4 4.8" {...stroke} />,
  alert: (
    <>
      <path d="M8 3.2 13.2 12.4H2.8L8 3.2Z" {...stroke} />
      <path d="M8 6.6v2.6" {...stroke} />
      <path d="M8 11h.01" {...stroke} />
    </>
  ),
  menu: (
    <>
      <path d="M3 4.5h10" {...stroke} />
      <path d="M3 8h10" {...stroke} />
      <path d="M3 11.5h10" {...stroke} />
    </>
  ),
  panel: (
    <>
      <rect x="2.6" y="3.2" width="10.8" height="9.6" rx="1.4" {...stroke} />
      <path d="M10 3.2v9.6" {...stroke} />
    </>
  ),
  chat: (
    <path
      d="M3.2 4.4c0-.8.6-1.4 1.4-1.4h6.8c.8 0 1.4.6 1.4 1.4v4.4c0 .8-.6 1.4-1.4 1.4H7.2L4.4 12.4V10.2H4.6c-.8 0-1.4-.6-1.4-1.4V4.4Z"
      {...stroke}
    />
  ),
  board: (
    <>
      <rect x="2.6" y="3.2" width="3.2" height="9.6" rx="0.8" {...stroke} />
      <rect x="6.4" y="3.2" width="3.2" height="6.4" rx="0.8" {...stroke} />
      <rect x="10.2" y="3.2" width="3.2" height="8" rx="0.8" {...stroke} />
    </>
  ),
  user: (
    <>
      <circle cx="8" cy="5.6" r="2.1" {...stroke} />
      <path d="M3.6 12.6c.6-2 2.2-3 4.4-3s3.8 1 4.4 3" {...stroke} />
    </>
  ),
  spark: (
    <path d="M8 2.6 8.9 6.4 12.8 7.3 8.9 8.2 8 12 7.1 8.2 3.2 7.3 7.1 6.4 8 2.6Z" {...stroke} />
  ),
  bell: (
    <>
      <path
        d="M4.2 10.4h7.6c-.7-.8-1.1-1.8-1.1-3.1V6.4A2.7 2.7 0 0 0 8 3.7a2.7 2.7 0 0 0-2.7 2.7v.9c0 1.3-.4 2.3-1.1 3.1Z"
        {...stroke}
      />
      <path d="M6.6 12.2a1.4 1.4 0 0 0 2.8 0" {...stroke} />
    </>
  ),
  shield: (
    <path
      d="M8 2.8 12.6 4.6v3.3c0 2.6-1.8 4.5-4.6 5.3-2.8-.8-4.6-2.7-4.6-5.3V4.6L8 2.8Z"
      {...stroke}
    />
  ),
  sliders: (
    <>
      <path d="M3 5.2h10" {...stroke} />
      <path d="M3 10.8h10" {...stroke} />
      <circle cx="6.2" cy="5.2" r="1.3" {...stroke} />
      <circle cx="9.8" cy="10.8" r="1.3" {...stroke} />
    </>
  ),
  apple: (
    <path
      fill="currentColor"
      d="M11.15 8.35c.02 1.72 1.5 2.3 1.52 2.31-.01.04-.24.82-.78 1.62-.47.7-.96 1.39-1.73 1.4-.75.02-1-.45-1.86-.45s-1.14.43-1.85.46c-.74.03-1.31-.74-1.79-1.43-1-1.44-1.76-4.07-.74-5.85.51-.88 1.42-1.44 2.41-1.45.75-.02 1.46.51 1.86.51s1.28-.63 2.16-.54c.37.02 1.4.15 2.06 1.12-.05.03-1.23.72-1.26 2.3ZM9.7 3.62c.4-.48.66-1.15.59-1.82-.57.02-1.26.38-1.67.86-.37.42-.69 1.1-.6 1.75.63.05 1.28-.32 1.68-.79Z"
    />
  ),
  download: (
    <>
      <path d="M8 2.8v7.1" {...stroke} />
      <path d="M5.2 7.4 8 10.2l2.8-2.8" {...stroke} />
      <path d="M3.4 12.8h9.2" {...stroke} />
    </>
  ),
  sync: (
    <>
      <path d="M12.6 6.2A4.8 4.8 0 0 0 4.1 5.1" {...stroke} />
      <path d="M3.4 3.4v2.6h2.6" {...stroke} />
      <path d="M3.4 9.8A4.8 4.8 0 0 0 11.9 10.9" {...stroke} />
      <path d="M12.6 12.6V10h-2.6" {...stroke} />
    </>
  ),
  calendar: (
    <>
      <rect x="2.6" y="3.6" width="10.8" height="9.8" rx="1.4" {...stroke} />
      <path d="M2.6 6.6h10.8" {...stroke} />
      <path d="M5.4 2.6v2" {...stroke} />
      <path d="M10.6 2.6v2" {...stroke} />
    </>
  ),
  clock: (
    <>
      <circle cx="8" cy="8" r="5.2" {...stroke} />
      <path d="M8 5.2V8l2.2 1.4" {...stroke} />
    </>
  ),
  chevronUp: <path d="M4 9.8 8 5.8 12 9.8" {...stroke} />,
  filter: (
    <>
      <path d="M2.8 4h10.4L9.4 8.4v3.4L6.6 13V8.4L2.8 4Z" {...stroke} />
    </>
  ),
  tag: (
    <>
      <path
        d="M2.8 8.6 7.4 13.2a1.2 1.2 0 0 0 1.7 0l4.1-4.1a1.2 1.2 0 0 0 0-1.7L8.6 2.8H4.2A1.4 1.4 0 0 0 2.8 4.2v4.4Z"
        {...stroke}
      />
      <circle cx="5.4" cy="5.4" r="0.7" fill="currentColor" />
    </>
  ),
  flag: (
    <>
      <path d="M4 13.2V3.2" {...stroke} />
      <path d="M4 3.4h7.4L9.8 6.2 11.4 9H4" {...stroke} />
    </>
  ),
  paperclip: (
    <path
      d="M10.8 7.2 6.6 11.4a2.2 2.2 0 1 1-3.1-3.1l5.2-5.2a1.5 1.5 0 0 1 2.1 2.1L6.2 9.8"
      {...stroke}
    />
  ),
  link: (
    <>
      <path d="M6.6 9.4 9.4 6.6" {...stroke} />
      <path d="M7.2 5.2 8.4 4a2.3 2.3 0 0 1 3.2 3.2L10.4 8.4" {...stroke} />
      <path d="M8.8 10.8 7.6 12a2.3 2.3 0 1 1-3.2-3.2L5.6 7.6" {...stroke} />
    </>
  ),
  trash: (
    <>
      <path d="M3.4 5h9.2" {...stroke} />
      <path d="M6.2 5V3.8h3.6V5" {...stroke} />
      <path d="M4.6 5.2 5.2 12.4h5.6l.6-7.2" {...stroke} />
    </>
  ),
  edit: (
    <>
      <path d="M9.6 3.6 12.4 6.4 6.2 12.6H3.4V9.8L9.6 3.6Z" {...stroke} />
      <path d="M8.4 4.8 11.2 7.6" {...stroke} />
    </>
  ),
  info: (
    <>
      <circle cx="8" cy="8" r="5.2" {...stroke} />
      <path d="M8 7.2v3.4" {...stroke} />
      <path d="M8 5.2h.01" {...stroke} />
    </>
  ),
  warning: (
    <>
      <path d="M8 3.2 13.2 12.4H2.8L8 3.2Z" {...stroke} />
      <path d="M8 6.6v2.6" {...stroke} />
      <path d="M8 11h.01" {...stroke} />
    </>
  ),
  columns: (
    <>
      <rect x="2.6" y="3.2" width="4.6" height="9.6" rx="1" {...stroke} />
      <rect x="8.8" y="3.2" width="4.6" height="9.6" rx="1" {...stroke} />
    </>
  ),
  grip: (
    <>
      <circle cx="6" cy="4.4" r="0.8" fill="currentColor" />
      <circle cx="10" cy="4.4" r="0.8" fill="currentColor" />
      <circle cx="6" cy="8" r="0.8" fill="currentColor" />
      <circle cx="10" cy="8" r="0.8" fill="currentColor" />
      <circle cx="6" cy="11.6" r="0.8" fill="currentColor" />
      <circle cx="10" cy="11.6" r="0.8" fill="currentColor" />
    </>
  ),
  eye: (
    <>
      <path d="M2.4 8s2.2-3.8 5.6-3.8S13.6 8 13.6 8s-2.2 3.8-5.6 3.8S2.4 8 2.4 8Z" {...stroke} />
      <circle cx="8" cy="8" r="1.6" {...stroke} />
    </>
  ),
  copy: (
    <>
      <rect x="5.4" y="5.4" width="7.2" height="7.2" rx="1.2" {...stroke} />
      <path
        d="M10.6 5.4V4.2A1.2 1.2 0 0 0 9.4 3H4.2A1.2 1.2 0 0 0 3 4.2v5.2A1.2 1.2 0 0 0 4.2 10.6H5.4"
        {...stroke}
      />
    </>
  ),
  minus: <path d="M3.5 8h9" {...stroke} />,
  inbox: (
    <>
      <path d="M2.8 8.4 4.4 3.6h7.2l1.6 4.8v4.2H2.8V8.4Z" {...stroke} />
      <path d="M2.8 8.4h3.2l.8 1.6h2.4l.8-1.6h3.2" {...stroke} />
    </>
  ),
  layout: (
    <>
      <rect x="2.6" y="3.2" width="10.8" height="9.6" rx="1.4" {...stroke} />
      <path d="M2.6 6.4h10.8" {...stroke} />
      <path d="M6.6 6.4v6.4" {...stroke} />
    </>
  ),
  mic: (
    <>
      <rect x="6" y="2.6" width="4" height="6.4" rx="2" {...stroke} />
      <path d="M4.2 7.6a3.8 3.8 0 0 0 7.6 0" {...stroke} />
      <path d="M8 11.4v2" {...stroke} />
    </>
  ),
  stop: <rect x="4.6" y="4.6" width="6.8" height="6.8" rx="1.2" fill="currentColor" />,
};

export function Icon({
  name,
  size = 'md',
  className,
}: {
  name: IconName;
  size?: IconSize;
  className?: string;
}) {
  return (
    <svg
      className={cx(styles.icon, styles[size], className)}
      viewBox="0 0 16 16"
      aria-hidden="true"
    >
      {name === 'google' ? (
        <>
          <path
            className={styles.googleBlue}
            d="M15.1 8.2c0-.5 0-1-.1-1.4H8.2v2.7h3.9c-.2.9-.7 1.6-1.5 2.1v1.8h2.4c1.4-1.3 2.1-3.2 2.1-5.2Z"
          />
          <path
            className={styles.googleGreen}
            d="M8.2 15.2c2 0 3.7-.7 4.9-1.8l-2.4-1.8c-.7.4-1.5.7-2.5.7-1.9 0-3.6-1.3-4.2-3.1H1.6v1.9c1.2 2.4 3.7 4.1 6.6 4.1Z"
          />
          <path
            className={styles.googleYellow}
            d="M4 9.2c-.1-.4-.2-.8-.2-1.2s.1-.8.2-1.2V4.9H1.6C1.2 5.8 1 6.9 1 8s.2 2.2.6 3.1L4 9.2Z"
          />
          <path
            className={styles.googleRed}
            d="M8.2 3.7c1.1 0 2.1.4 2.8 1.1l2.1-2.1C11.9 1.5 10.2.8 8.2.8 5.3.8 2.8 2.5 1.6 4.9L4 6.8c.6-1.8 2.3-3.1 4.2-3.1Z"
          />
        </>
      ) : (
        paths[name]
      )}
    </svg>
  );
}
