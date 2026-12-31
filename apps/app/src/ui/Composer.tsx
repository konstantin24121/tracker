import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from './Icon';
import { IconButton } from './IconButton';
import styles from './Composer.module.css';

function readTokenPx(name: string): number {
  return Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name));
}

export function Composer({
  placeholder,
  disabled,
  agent,
  usage,
  onSubmit,
}: {
  placeholder: string;
  disabled?: boolean;
  agent?: ReactNode;
  usage?: string | null;
  onSubmit?: (value: string) => void;
}) {
  const { t } = useTranslation();
  const [value, setValue] = useState('');
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const resize = () => {
    const input = inputRef.current;
    if (!input) return;
    input.style.height = 'auto';
    const max = readTokenPx('--size-composer-max');
    input.style.height = `${Math.min(input.scrollHeight, max)}px`;
  };

  useEffect(() => {
    resize();
  }, [value]);

  const submit = () => {
    const next = value.trim();
    if (!next || disabled) return;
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

  return (
    <form className={styles.wrap} onSubmit={onForm}>
      <div className={styles.box}>
        <textarea
          ref={inputRef}
          className={styles.input}
          rows={1}
          value={value}
          placeholder={placeholder}
          disabled={disabled}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={onKeyDown}
        />
        <div className={styles.toolbar}>
          <div className={styles.leading}>
            <IconButton label={t('flow.attach')} size="sm" disabled>
              <Icon name="plus" size="sm" />
            </IconButton>
            {agent}
          </div>
          <div className={styles.trailing}>
            {usage ? <span className={styles.usage}>{usage}</span> : null}
            <IconButton
              type="submit"
              label={t('common.send')}
              variant="primary"
              className={styles.send}
              disabled={disabled || value.trim().length === 0}
            >
              <Icon name="send" size="sm" />
            </IconButton>
          </div>
        </div>
      </div>
    </form>
  );
}
