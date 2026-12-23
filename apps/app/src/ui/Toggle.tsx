import styles from './Toggle.module.css';

export function Toggle({
  checked,
  onChange,
  label,
  hideLabel = false,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  hideLabel?: boolean;
}) {
  const control = (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={styles.switch}
      onClick={() => onChange(!checked)}
    >
      <span className={styles.knob} />
    </button>
  );

  if (hideLabel) return control;

  return (
    <div className={styles.row}>
      <span className={styles.label}>{label}</span>
      {control}
    </div>
  );
}
