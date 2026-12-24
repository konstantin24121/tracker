import { z } from 'zod';

export const SourceKind = z.enum(['jira', 'gitlab', 'slack']);
export type SourceKind = z.infer<typeof SourceKind>;

export const ConnectionStatus = z.enum(['active', 'invalid_credentials', 'disabled']);
export type ConnectionStatus = z.infer<typeof ConnectionStatus>;

/** Способ, которым пользователь авторизовал источник. */
export const ConnectionAuthMethod = z.enum(['oauth', 'api_token']);
export type ConnectionAuthMethod = z.infer<typeof ConnectionAuthMethod>;

/** Режим разрешения операции коннекшена на стороне Tacker. */
export const ConnectionPermissionMode = z.enum(['always_allow', 'needs_approval']);
export type ConnectionPermissionMode = z.infer<typeof ConnectionPermissionMode>;

export const ConnectionHttpMethod = z.enum(['GET', 'POST']);
export type ConnectionHttpMethod = z.infer<typeof ConnectionHttpMethod>;

/** Публичная операция коннекшена: путь, по которому сервер ходит во внешний API. */
export const ConnectionOperation = z.object({
  id: z.string(),
  method: ConnectionHttpMethod,
  path: z.string(),
  defaultMode: ConnectionPermissionMode,
});
export type ConnectionOperation = z.infer<typeof ConnectionOperation>;

/** Подключение пользователя к внешнему источнику. Секреты в контракт не попадают никогда. */
export const Connection = z.object({
  id: z.string(),
  ownerId: z.string(),
  kind: SourceKind,
  name: z.string(),
  baseUrl: z.url(),
  status: ConnectionStatus,
  authMethod: ConnectionAuthMethod,
  accountLabel: z.string().nullable(),
  siteName: z.string().nullable(),
  permissions: z.record(z.string(), ConnectionPermissionMode),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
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
