# Монорепозиторий и соглашения

## Структура

```
tacker/
├── apps/
│   ├── app/            # web (React + Vite); UI-кит `src/ui`, UX-компоненты `src/ux`
│   ├── gateway/        # публичный API, авторизация запросов, прокси в сервисы
│   ├── auth-service/   # Google OAuth, users, sessions
│   ├── connectors/     # OAuth-подключения, шифрование кредов, API источников
│   ├── agent/          # токены Claude/Cursor/OpenAI, диалог внутри Flow
│   └── flows/          # CRUD Flow: title и настройки слоёв
├── packages/
│   ├── shared/         # контракты фронт ↔ бек: zod-схемы, типы, пути API, доменная модель
│   └── service-kit/    # только для бекенда: config, logger, mongo, JWT, шифрование, внутренние заголовки
├── scripts/            # dev-утилиты (dev-mongo)
├── docs/               # база знаний
└── AGENTS.md           # правила для AI-агентов
```

Менеджер пакетов — **npm workspaces** (см. [ADR-0001](../adr/0001-monorepo-npm-workspaces.md)). Порядок в `workspaces` в корневом `package.json` = порядок сборки (сначала packages).

## Внутренние пакеты без сборки в dev

`@tacker/shared` и `@tacker/service-kit` экспортируют исходники через кастомное условие экспорта:

```json
"exports": { ".": {
  "@tacker/source": "./src/index.ts",
  "types": "./dist/index.d.ts",
  "default": "./dist/index.js"
} }
```

- dev-сервисы запускаются через `tsx --conditions=@tacker/source`, Vite — `resolve.conditions`, tsc — `customConditions` в `tsconfig.base.json` → правки в shared подхватываются сразу.
- prod (`npm run build` + `node dist/main.js`) использует собранный `dist`.

## Правила кода

- TypeScript strict, ESM, относительные импорты с расширением `.js` (требование NodeNext).
- Всё, что пересекает границу фронт ↔ бек, — zod-схема в `packages/shared`; тип выводится через `z.infer`. Схема и тип называются одинаково (`export const User = z.object(...)`, `export type User = z.infer<typeof User>`).
- Конфиг сервиса — zod-схема env в `src/config.ts`, чтение через `loadConfig()` из service-kit. Никаких `process.env.X` по коду.
- Ошибки HTTP — формат `ApiErrorResponse` (`{ error: { code, message } }`), отправка через `sendError()`.
- MongoDB — нативный драйвер, репозиторий на коллекцию (`*/repository.ts`), индексы создаются в `ensureIndexes()` при старте. Наружу — DTO (`toXxxDto`), не документы.
- Структура сервиса: `main.ts` (bootstrap) → `app.ts` (`buildApp`, удобно для тестов) → `routes/*` → `<домен>/repository.ts`.
- Тексты интерфейса — через `react-i18next` и словари в `apps/app/src/locale/` (сейчас `dictionary.en.ts`). Логи — на русском, идентификаторы и коды — на английском.

## Как добавить новый микросервис

1. `apps/<name>-service/` по образцу `auth-service` (package.json со скриптами `dev/build/start/typecheck`, tsconfig, `src/config.ts`, `src/app.ts`, `src/main.ts`).
2. Добавить в `workspaces` корневого `package.json` и в скрипт `dev` (concurrently).
3. Порт и URL — в `.env.example` (`<NAME>_SERVICE_PORT`, `<NAME>_SERVICE_URL`).
4. Маршрут в gateway: `apps/gateway/src/app.ts` → `upstreams()`.
5. Контракты — в `packages/shared`, публичные пути — в `ApiRoutes`.
6. Обновить `docs/architecture/overview.md`.

## Скрипты

| Команда             | Что делает                               |
| ------------------- | ---------------------------------------- |
| `npm run dev`       | mongo + все сервисы + web в watch-режиме |
| `npm run typecheck` | tsc по всем workspace                    |
| `npm run build`     | сборка всех workspace                    |
| `npm run format`    | prettier                                 |
