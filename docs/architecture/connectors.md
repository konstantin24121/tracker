# Источники данных (коннекторы)

Статус: **проектирование** (этап 1). Сервис `connectors` — единственный, кто знает креды и ходит во внешние API.

## Общие принципы

- Только **чтение** на первых этапах.
- Креды шифруются (AES-256-GCM, ключ из KMS/env `CONNECTORS_ENCRYPTION_KEY`), в API отдаётся только `Connection` без секретов.
- Для каждого источника — нормализованные типы (issue, merge request, message), которые используют скрипты флоу через `FlowContext`.
- Учёт rate limit'ов и ретраи с backoff внутри коннектора; кэш ответов на время одного `SyncRun`.
- Инкрементальная синхронизация по `updated`/`since`, где API это позволяет.

## Jira

|                     |                                                                                                       |
| ------------------- | ----------------------------------------------------------------------------------------------------- |
| API                 | Jira Cloud REST v3 / Jira Server/DC REST v2                                                           |
| Авторизация (MVP)   | Cloud: email + API token (Basic). Server/DC: Personal Access Token (Bearer)                           |
| Авторизация (позже) | OAuth 2.0 (3LO) для Cloud                                                                             |
| Ключевые методы     | `GET /rest/api/3/search/jql` (JQL), `GET /issue/{key}` (+ `changelog`), `GET /issue/{key}/remotelink` |
| Лимиты              | Cloud — адаптивные, ориентироваться на `Retry-After`                                                  |

## GitLab

|                     |                                                                                                                |
| ------------------- | -------------------------------------------------------------------------------------------------------------- |
| API                 | REST v4 (GraphQL — при необходимости)                                                                          |
| Авторизация (MVP)   | Personal Access Token, scope `read_api`                                                                        |
| Авторизация (позже) | OAuth 2.0 application                                                                                          |
| Ключевые методы     | `GET /merge_requests?scope=…`, `GET /projects/:id/merge_requests/:iid/approvals`, `/discussions`, `/pipelines` |
| Лимиты              | по умолчанию ~2000 req/min на пользователя (self-managed настраивается)                                        |

## Slack

|                 |                                                                                                                               |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| API             | Web API                                                                                                                       |
| Авторизация     | Slack App + OAuth v2 (user token), scopes: `channels:history`, `groups:history`, `channels:read`, `users:read`, `search:read` |
| Ключевые методы | `conversations.history`, `conversations.replies`, `search.messages`, `users.info`                                             |
| Лимиты          | Tier 3 (~50 req/min) для history; `search.messages` — Tier 2                                                                  |
| Особенности     | Для приватных каналов нужен доступ пользователя; ссылки на MR/Jira ищутся в тексте и `attachments`                            |

## Расширение

Новый источник = новый модуль коннектора + значение в `SourceKind` (`packages/shared/src/domain/source.ts`) + нормализованные типы + методы в `FlowContext` + документация здесь.
