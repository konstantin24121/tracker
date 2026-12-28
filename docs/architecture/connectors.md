# Источники данных (коннекторы)

Статус: **Jira, GitLab и Slack подключены** (этап 1): API-токен и OAuth Jira, personal access token GitLab (gitlab.com и self-hosted на любом корпоративном HTTPS-домене), user token и OAuth Slack, публичные пути операций, пермишены. Сервис `connectors` — единственный, кто знает креды и ходит во внешние API. Сырые ответы источников на сервере не хранятся: снимок пишется в IndexedDB браузера (см. ADR-0007).

## Общие принципы

- Только **чтение** на первых этапах.
- Креды шифруются (AES-256-GCM, ключ из env `CONNECTORS_ENCRYPTION_KEY`), в API отдаётся только `Connection` без секретов.
- Подключение идёт по API-токену или OAuth. Публичные пути операций живут в `packages/shared` (`ConnectionOperations`) и вызываются через gateway.
- На нашей стороне у каждой операции есть пермишен: `always_allow` или `needs_approval`.
- Для каждого источника — нормализованные типы (issue, merge request, message), которые используют скрипты флоу через `FlowContext`.
- Учёт rate limit'ов и ретраи с backoff внутри коннектора; кэш ответов на время одного `SyncRun`.
- Инкрементальная синхронизация по `updated`/`since`, где API это позволяет. Для Jira клиент хранит метку последнего синка в IndexedDB и при повторе запрашивает только изменившиеся issue (ADR-0009). Для GitLab та же метка отбирает репозитории, merge request'ы и пайплайны; ветки перечитываются у репозиториев, которые изменились. Для Slack повторный синк передаёт `oldest` в историю канала.

## Jira

|                     |                                                                                                                                                       |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| API                 | Jira Cloud REST v3 / Jira Server/DC REST v2                                                                                                           |
| Авторизация (MVP)   | Cloud: API-токен Atlassian (email + token) или OAuth 2.0 (3LO), scopes `read:jira-work`, `read:jira-user`, `offline_access`                           |
| Авторизация (позже) | Server/DC: Personal Access Token                                                                                                                      |
| Callback            | `${PUBLIC_URL}/api/connections/jira/oauth/callback`                                                                                                   |
| Подключение токеном | `POST /api/connections/jira/token` `{ baseUrl, email, apiToken }`                                                                                     |
| Публичные пути      | `GET /api/connections/:id/jira/myself`, `/projects`, `/issues`, `/issues/:issueKey`, `/search?jql=`, `/users?accountIds=` или список/`query`          |
| Ключевые методы     | `GET /rest/api/3/myself`, `/project/search`, `/search/jql`, `/issue/{key}`, `/user?accountId=`, `/users/search`, `/user/search`                       |
| Список задач        | `GET /issues?updatedSince=&nextPageToken=` → одна страница `POST /rest/api/3/search/jql`. Без метки — полный список; с меткой — `updated >=` epoch мс |
| Лимиты              | Cloud — адаптивные, ориентироваться на `Retry-After`                                                                                                  |

## GitLab

|                     |                                                                                                                                                                                                                            |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| API                 | REST v4 на любом HTTPS-хосте: `https://gitlab.com` или корпоративный self-hosted, в том числе с префиксом пути                                                                                                             |
| Авторизация (MVP)   | Personal Access Token, scope `read_api`                                                                                                                                                                                    |
| Авторизация (позже) | OAuth 2.0 application                                                                                                                                                                                                      |
| Подключение токеном | `POST /api/connections/gitlab/token` `{ baseUrl, apiToken }`                                                                                                                                                               |
| Публичные пути      | `GET /api/connections/:id/gitlab/myself`, `/projects`, `/projects/:projectId/branches`, `/merge-requests`, `/projects/:projectId/merge-requests/:iid`, `/projects/:projectId/pipelines`, `/users?ids=` или список/`search` |
| Ключевые методы     | `GET /api/v4/user`, `/projects?membership=true`, `/projects/:id/repository/branches`, `/merge_requests?scope=all`, `/projects/:id/pipelines`, `/users/:id`, `/users`                                                       |
| Список данных       | Репозитории, ветки, merge request'ы и пайплайны (билды) постранично. Без метки — полный снимок; с меткой — `last_activity_after` / `updated_after`                                                                         |
| Лимиты              | по умолчанию ~2000 req/min на пользователя (self-managed настраивается); коннектор повторяет запрос при `429`                                                                                                              |

## Slack

|                     |                                                                                                                                                                                                            |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| API                 | Web API `https://slack.com/api`                                                                                                                                                                            |
| Авторизация (MVP)   | User token (`xoxp-…`), scopes: `channels:history`, `groups:history`, `im:history`, `mpim:history`, `channels:read`, `groups:read`, `im:read`, `mpim:read`, `users:read`, `users:read.email`, `search:read` |
| Авторизация (позже) | Slack App + OAuth v2 (user token), те же scopes                                                                                                                                                            |
| Callback            | `${PUBLIC_URL}/api/connections/slack/oauth/callback`                                                                                                                                                       |
| Подключение токеном | `POST /api/connections/slack/token` `{ baseUrl, apiToken }`                                                                                                                                                |
| Публичные пути      | `GET /api/connections/:id/slack/myself`, `/channels`, `/channels/:channelId/messages`, `/channels/:channelId/threads/:threadTs`, `/search?query=`, `/users?ids=` или список/`search`                       |
| Ключевые методы     | `auth.test`, `users.info`, `users.list`, `conversations.list`, `conversations.history`, `conversations.replies`, `search.messages`                                                                         |
| Список данных       | Каналы постранично, сообщения канала с курсором. Без метки — полный снимок; с меткой — `oldest` от `syncedAt`                                                                                              |
| Лимиты              | Tier 3 (~50 req/min) для history; `search.messages` — Tier 2; коннектор повторяет запрос при `ratelimited` / `429`                                                                                         |
| Особенности         | Для приватных каналов нужен доступ пользователя; ссылки на MR/Jira ищутся в тексте и `attachments`                                                                                                         |

## Расширение

Новый источник = новый модуль коннектора + значение в `SourceKind` (`packages/shared/src/domain/source.ts`) + нормализованные типы + методы в `FlowContext` + документация здесь.
