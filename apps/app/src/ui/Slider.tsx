import type { InputHTMLAttributes } from 'react';
import { cx } from './cx';
import styles from './Slider.module.css';

export function Slider({
  className,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  return <input type="range" className={cx(styles.slider, className)} {...rest} />;
}
