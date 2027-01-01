import { useEffect, useRef, type ReactNode } from 'react';
import { ChatMarkdown } from './ChatMarkdown';
import { ChatThink } from './ChatThink';
import { cx } from './cx';
import styles from './Message.module.css';

export function MessageThread({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
  });

  return (
    <div ref={ref} className={styles.thread}>
      {children}
    </div>
  );
}

export function Message({
  role,
  thinking,
  thinkingLabel,
  thinkingLabels,
  pending,
  canceled,
  canceledLabel,
  children,
}: {
  role: 'user' | 'assistant';
  thinking?: string | null;
  thinkingLabel?: string;
  thinkingLabels?: string[];
  pending?: boolean;
  canceled?: boolean;
  canceledLabel?: string;
  children?: ReactNode;
}) {
  const text = typeof children === 'string' ? children : null;

  return (
    <>
      <div className={cx(styles.row, styles[role])}>
        <div className={styles.bubble}>
          {role === 'assistant' && (pending || thinking || thinkingLabel) ? (
            <ChatThink
              label={thinkingLabel ?? ''}
              labels={thinkingLabels}
              pending={pending}
              children={pending ? null : thinking}
            />
          ) : null}
          {text ? role === 'assistant' ? <ChatMarkdown text={text} /> : text : children}
        </div>
      </div>
      {canceled && canceledLabel ? <div className={styles.canceled}>{canceledLabel}</div> : null}
    </>
  );
}
