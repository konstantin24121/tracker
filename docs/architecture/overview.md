# Архитектура: обзор

## Сервисы

| Сервис              | Статус        | Ответственность                                                                                                                                                                               | Данные (MongoDB)                                          |
| ------------------- | ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| `apps/app`          | ✅ этап 0     | SPA: вход, флоу, команда, подключения, агенты, чат с агентом, каталог UI на `/dev`                                                                                                            | —                                                         |
| `apps/gateway`      | ✅ этап 0     | Единая точка входа `/api/*`: проверка access-токена, маршрутизация, проставление идентичности                                                                                                 | —                                                         |
| `apps/auth-service` | ✅ этап 0     | Google OAuth, пользователи, сессии, выпуск токенов, ручные матчи людей                                                                                                                        | `users`, `sessions`, `user_matches`                       |
| `connectors`        | ✅ этап 1     | Подключения к источникам, OAuth и API-токен Jira, personal access token GitLab, user token и OAuth Slack, хранение кредов (шифрование), клиенты Jira, GitLab и Slack, публичные пути операций | `connections`, `credentials`                              |
| `flows`             | ✅ CRUD       | CRUD Flow пользователя: title, схема слоя данных, настройки визуализации и инструкции. Сборка набора идёт в браузере по локальному снимку                                                     | `flows`                                                   |
| `scheduler`         | план (этап 2) | Периодический запуск синхронизаций, очередь заданий                                                                                                                                           | `jobs`                                                    |
| `runner`            | план (этап 3) | Изолированное исполнение скриптов флоу                                                                                                                                                        | —                                                         |
| `agent`             | ✅ чат        | Подключения Claude, Cursor и OpenAI по токену, шифрование кредов, диалог внутри Flow с памятью и Think                                                                                        | `agent_connections`, `agent_credentials`, `conversations` |

## Схема

```mermaid
flowchart LR
  Browser[Браузер / apps/app] -->|/api/*| GW[gateway]
  GW -->|/auth/*| AUTH[auth-service]
  GW -->|/connections/*| CONN[connectors]
  GW -->|/agent/*| AGENT[agent]
  GW -->|/flows/*| FLOWS[flows]
  SCHED[scheduler] -.-> FLOWS
  FLOWS -.->|run script| RUNNER[runner]
  RUNNER -.->|fetch data via| CONN
  AGENT -.->|validate / dry-run| RUNNER
  CONN --> JIRA[(Jira API)]
  CONN --> GITLAB[(GitLab API)]
  CONN --> SLACK[(Slack API)]
  AGENT --> CLAUDE[(Claude API)]
  AGENT --> CURSOR[(Cursor API)]
  AGENT --> OPENAI[(OpenAI API)]
  AGENT -->|read Flow| FLOWS
  AUTH --> MONGO[(MongoDB)]
  CONN --> MONGO
  AGENT --> MONGO
  FLOWS --> MONGO
```

Сплошные линии — реализовано, пунктир — план.

## Ключевые правила

1. **Только gateway торчит наружу.** Внутренние сервисы слушают внутреннюю сеть и доверяют заголовкам `x-tacker-user-id` / `x-tacker-session-id`, которые проставляет gateway (и вырезает из клиентских запросов). См. [auth.md](auth.md).
2. **Каждый сервис владеет своими коллекциями.** Чужие коллекции не читаются напрямую — только через API сервиса-владельца. Сейчас все сервисы в одной БД `tacker` для простоты dev; в проде можно разнести по БД без изменения кода (имя БД — из `MONGO_URL`).
3. **Контракты — в `packages/shared`.** Любой HTTP-ответ, который видит фронтенд, описан zod-схемой в shared. Фронтенд валидирует ответы этими же схемами.
4. **Креды источников не покидают `connectors`.** Скрипты флоу получают данные через API коннекторов, а не токены. Токены AI-агентов не покидают `agent`.
5. **Сырые данные источников не хранятся на сервере Tacker.** Фронтенд кладёт снимок в IndexedDB браузера. Учётки людей из источников тоже живут в этой локальной базе, склеиваются в карточки `Person` и показываются на странице Team.
6. **Межсервисное общение — HTTP (JSON)** на старте. Очереди (для синхронизаций) — когда появится `scheduler`; кандидат — коллекция-очередь в Mongo или BullMQ/Redis (см. open-questions).

## Поток синхронизации (целевой)

```mermaid
sequenceDiagram
  participant S as scheduler
  participant F as flows
  participant R as runner
  participant C as connectors
  S->>F: flow due (flowId)
  F->>R: run(FlowScript@active, flow config)
  R->>C: fetch(connectionId, query) ×N
  C-->>R: нормализованные данные
  R-->>F: WorkItems + stage + RequirementState[]
  F->>F: upsert work_items, записать SyncRun
```

## Технологии

- **Node.js ≥ 22, TypeScript (strict), ESM.**
- **Fastify 5** — HTTP во всех сервисах; `@fastify/http-proxy` в gateway.
- **MongoDB** — нативный драйвер `mongodb` (без ODM); схемы документов — TS-интерфейсы в репозиториях сервиса.
- **zod 4** — валидация env, входов и контрактов.
- **jose** — JWT (access-токены, проверка Google id_token).
- **React 19 + Vite + react-router + TanStack Query + react-i18next** — фронтенд.
