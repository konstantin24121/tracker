import { useState, type FormEvent, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from './Icon';
import { IconButton } from './IconButton';
import styles from './Composer.module.css';

export function Composer({
  placeholder,
  hint,
  disabled,
  onSubmit,
}: {
  placeholder: string;
  hint?: string;
  disabled?: boolean;
  onSubmit?: (value: string) => void;
}) {
  const { t } = useTranslation();
  const [value, setValue] = useState('');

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
          className={styles.input}
          rows={1}
          value={value}
          placeholder={placeholder}
          disabled={disabled}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={onKeyDown}
        />
        <IconButton
          type="submit"
          label={t('common.send')}
          variant="primary"
          disabled={disabled || value.trim().length === 0}
        >
          <Icon name="send" size="sm" />
        </IconButton>
      </div>
      {hint ? <p className={styles.hint}>{hint}</p> : null}
    </form>
  );
}
