import type { ReactNode } from 'react';
import { Brand } from './Brand';
import { Heading } from './Heading';
import { LoginFlowAnimation } from './LoginFlowAnimation';
import { Text } from './Text';
import styles from './LoginLayout.module.css';

export function LoginLayout({
  title,
  subtitle,
  footer,
  children,
}: {
  title: string;
  subtitle: string;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={styles.layout} data-theme="login">
      <div className={styles.brand}>
        <Brand appearance="plain" />
      </div>
      <div className={styles.form}>
        <div className={styles.copy}>
          <Heading as="h1" size="display" family="serif">
            {title}
          </Heading>
          <Text size="lg" tone="muted">
            {subtitle}
          </Text>
        </div>
        <div className={styles.panel}>
          {children}
          {footer ? <div className={styles.footer}>{footer}</div> : null}
        </div>
      </div>
      <div className={styles.art}>
        <LoginFlowAnimation />
      </div>
    </div>
  );
}
