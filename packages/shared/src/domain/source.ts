import { z } from 'zod';

export const SourceKind = z.enum(['jira', 'gitlab', 'slack']);
export type SourceKind = z.infer<typeof SourceKind>;

export const ConnectionStatus = z.enum(['active', 'invalid_credentials', 'disabled']);
export type ConnectionStatus = z.infer<typeof ConnectionStatus>;

/** Подключение пользователя к внешнему источнику. Секреты в контракт не попадают никогда. */
export const Connection = z.object({
  id: z.string(),
  ownerId: z.string(),
  kind: SourceKind,
  name: z.string(),
  baseUrl: z.url(),
  status: ConnectionStatus,
  createdAt: z.iso.datetime(),
});
export type Connection = z.infer<typeof Connection>;

/** Ссылка задачи на объект во внешнем источнике (issue, MR, тред). */
export const ExternalRef = z.object({
  connectionId: z.string(),
  kind: SourceKind,
  entity: z.string(),
  externalId: z.string(),
  url: z.url().optional(),
});
export type ExternalRef = z.infer<typeof ExternalRef>;
