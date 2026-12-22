# Локальная разработка

## Требования

- Node.js ≥ 22.12 (проверено на 26), npm ≥ 10.
- MongoDB — не обязательно: `npm run dev` сам поднимает `mongod` через `mongodb-memory-server` на `127.0.0.1:27017` с данными в `.data/mongo` (при первом запуске скачивается бинарник ~100 МБ). Если на 27017 уже есть MongoDB (локальный или `docker compose up -d`), используется он.

## Первый запуск

```bash
npm install
cp .env.example .env
# сгенерировать JWT_SECRET:
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
# заполнить GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET — см. docs/architecture/auth.md
npm run dev
```

Открыть http://localhost:5280.

## Порты

| Что          | Адрес                                               |
| ------------ | --------------------------------------------------- |
| Web (Vite)   | http://localhost:5280 — проксирует `/api` → gateway |
| gateway      | http://127.0.0.1:4000                               |
| auth-service | http://127.0.0.1:4001 (только внутренний)           |
| MongoDB      | mongodb://127.0.0.1:27017/tacker                    |

Браузер ходит только на `:5280`: благодаря прокси Vite фронтенд и API на одном origin, cookie `SameSite=Lax` работают без CORS.

## Переменные окружения

Полный список с комментариями — `.env.example`. `.env` ищется вверх от рабочей директории сервиса, поэтому достаточно одного файла в корне. Уже заданные переменные окружения не перезаписываются.

## Полезное

- Проверить API: `curl http://localhost:5280/api/health`, `curl -i http://localhost:5280/api/auth/me` (→ 401 без входа).
- Сбросить локальную БД: остановить `npm run dev`, удалить `.data/mongo`.
- Логи всех сервисов идут в один терминал с префиксами `[mongo] [auth] [gateway] [app]`.
