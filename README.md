# Tacker

Персональный трекер рабочего процесса: собирает задачи из Jira, GitLab, Slack и раскладывает их по этапам вашего собственного флоу, автоматически проверяя, что сделано на каждом этапе. Процесс настраивается в диалоге с агентом.

## Быстрый старт

```bash
npm install
cp .env.example .env   # заполнить JWT_SECRET, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET
npm run dev            # MongoDB + auth-service + connectors + gateway + web
```

Открыть http://localhost:5280. Настройка Google OAuth — [docs/architecture/auth.md](docs/architecture/auth.md#настройка-google-oauth-client).

## Структура

| Путь                   | Что                                                       |
| ---------------------- | --------------------------------------------------------- |
| `apps/app`             | Web-приложение (React, Vite)                              |
| `apps/gateway`         | Публичный API `/api/*`, проверка сессии, прокси в сервисы |
| `apps/auth-service`    | Google OAuth, пользователи, сессии                        |
| `apps/connectors`      | OAuth-подключения, шифрование кредов, API Jira            |
| `packages/shared`      | Контракты фронт ↔ бек (zod) и доменная модель             |
| `packages/service-kit` | Общие утилиты бекенда                                     |
| `docs/`                | [База знаний](docs/README.md)                             |

## Команды

`npm run dev` · `npm run typecheck` · `npm run build` · `npm run format`
