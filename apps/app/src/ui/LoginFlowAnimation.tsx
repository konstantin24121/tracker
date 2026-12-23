import { Alignment, Fit, Layout, useRive } from '@rive-app/react-canvas';
import src from '../animations/login-flow.riv?url';
import styles from './LoginFlowAnimation.module.css';

const layout = new Layout({ fit: Fit.Contain, alignment: Alignment.Center });

export function LoginFlowAnimation() {
  const reduceMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const { RiveComponent } = useRive({
    src,
    stateMachines: 'State Machine 1',
    autoplay: !reduceMotion,
    layout,
  });

  return <RiveComponent className={styles.root} aria-hidden />;
}
