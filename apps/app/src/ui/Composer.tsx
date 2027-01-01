import {
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import { cx } from './cx';
import { Icon } from './Icon';
import { IconButton } from './IconButton';
import { Text } from './Text';
import { useSpeechDictation } from './useSpeechDictation';
import styles from './Composer.module.css';

function readTokenPx(name: string): number {
  return Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name));
}

function singleLineHeight(input: HTMLTextAreaElement): number {
  const style = getComputedStyle(input);
  return (
    Number.parseFloat(style.lineHeight) +
    Number.parseFloat(style.paddingTop) +
    Number.parseFloat(style.paddingBottom)
  );
}

function contentHeight(input: HTMLTextAreaElement): number {
  const previousHeight = input.style.height;
  const previousMinHeight = input.style.minHeight;
  input.style.minHeight = '0';
  input.style.height = '0';
  const height = input.scrollHeight;
  input.style.minHeight = previousMinHeight;
  input.style.height = previousHeight;
  return height;
}

export function Composer({
  placeholder,
  disabled,
  agent,
  model,
  usage,
  pending,
  dictation,
  onSubmit,
  onStop,
}: {
  placeholder: string;
  disabled?: boolean;
  agent?: ReactNode;
  model?: ReactNode;
  usage?: string | null;
  pending?: boolean;
  dictation?: { connectionId: string; model: string } | null;
  onSubmit?: (value: string) => void;
  onStop?: () => void;
}) {
  const { t } = useTranslation();
  const [value, setValue] = useState('');
  const [stacked, setStacked] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const inlineWidthRef = useRef(0);
  const speech = useSpeechDictation({
    value,
    onChange: setValue,
    disabled,
    connectionId: dictation?.connectionId,
    model: dictation?.model,
  });

  const resize = () => {
    const input = inputRef.current;
    if (!input) return;
    const max = readTokenPx('--size-composer-max');
    const line = singleLineHeight(input);

    if (!value) {
      inlineWidthRef.current = input.clientWidth;
      if (stacked) setStacked(false);
      input.style.height = 'auto';
      input.style.height = `${Math.min(Math.max(contentHeight(input), line), max)}px`;
      return;
    }

    if (!stacked) inlineWidthRef.current = input.clientWidth;

    const previousWidth = input.style.width;
    if (stacked && inlineWidthRef.current > 0) {
      input.style.width = `${inlineWidthRef.current}px`;
    }
    const wrapHeight = contentHeight(input);
    input.style.width = previousWidth;
    const nextStacked = wrapHeight > line + 1;
    if (nextStacked !== stacked) setStacked(nextStacked);

    input.style.height = 'auto';
    input.style.height = `${Math.min(Math.max(input.scrollHeight, line), max)}px`;
  };

  useLayoutEffect(() => {
    resize();
  }, [value, stacked]);

  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const observer = new ResizeObserver(() => resize());
    observer.observe(box);
    return () => observer.disconnect();
  }, [stacked, value]);

  const submit = () => {
    const next = value.trim();
    if (!next || disabled || pending) return;
    speech.stop(false);
    onSubmit?.(next);
    setValue('');
  };

  const onForm = (event: FormEvent) => {
    event.preventDefault();
    submit();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
  };

  const dictationError =
    speech.error === 'denied'
      ? t('flow.dictationDenied')
      : speech.detail
        ? speech.detail
        : speech.error === 'needConnect'
          ? t('flow.dictationNeedAgent')
          : speech.error === 'noCredits'
            ? t('flow.dictationNoCredits')
            : speech.error === 'failed'
              ? t('flow.dictationFailed')
              : null;

  return (
    <form className={styles.wrap} onSubmit={onForm}>
      <div ref={boxRef} className={cx(styles.box, stacked && styles.stacked)}>
        <textarea
          ref={inputRef}
          className={styles.input}
          rows={1}
          value={value}
          placeholder={speech.listening ? t('flow.listening') : placeholder}
          disabled={disabled}
          onChange={(event) => {
            speech.stop(false);
            setValue(event.target.value);
          }}
          onKeyDown={onKeyDown}
        />
        <div className={styles.trailing}>
          {usage ? <span className={styles.usage}>{usage}</span> : null}
          {speech.supported && dictation ? (
            <IconButton
              label={speech.listening ? t('flow.stopDictation') : t('flow.startDictation')}
              size="sm"
              className={cx(styles.mic, speech.listening && styles.micLive)}
              disabled={disabled}
              onClick={speech.toggle}
            >
              <Icon name="mic" size="md" />
            </IconButton>
          ) : null}
          {pending ? (
            <IconButton
              label={t('flow.stopResponse')}
              variant="primary"
              size="sm"
              className={styles.send}
              onClick={onStop}
            >
              <Icon name="stop" size="md" />
            </IconButton>
          ) : (
            <IconButton
              type="submit"
              label={t('common.send')}
              variant="primary"
              size="sm"
              className={styles.send}
              disabled={disabled || value.trim().length === 0}
            >
              <Icon name="send" size="md" />
            </IconButton>
          )}
        </div>
      </div>
      {dictationError ? (
        <Text size="xs" tone="danger" className={styles.error}>
          {dictationError}
        </Text>
      ) : null}
      {agent || model ? (
        <div className={styles.meta}>
          {agent}
          {model}
        </div>
      ) : null}
    </form>
  );
}
