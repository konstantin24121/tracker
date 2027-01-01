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
| connectors   | http://127.0.0.1:4002 (только внутренний)           |
| agent        | http://127.0.0.1:4003 (только внутренний)           |
| flows        | http://127.0.0.1:4004 (только внутренний)           |
| MongoDB      | mongodb://127.0.0.1:27017/tacker                    |

Браузер ходит только на `:5280`: благодаря прокси Vite фронтенд и API на одном origin, cookie `SameSite=Lax` работают без CORS.

## Переменные окружения

Полный список с комментариями — `.env.example`. `.env` ищется вверх от рабочей директории сервиса, поэтому достаточно одного файла в корне. Уже заданные переменные окружения не перезаписываются.

## Полезное

- Проверить API: `curl http://localhost:5280/api/health`, `curl -i http://localhost:5280/api/auth/me` (→ 401 без входа).
- Сбросить локальную БД: остановить `npm run dev`, удалить `.data/mongo`.
- Логи всех сервисов идут в один терминал с префиксами `[mongo] [auth] [connectors] [agent] [flows] [gateway] [app]`.
- Агенты: страница Agents → Claude, Cursor или OpenAI → вставить API-токен. Для OpenAI можно указать совместимый HTTPS-адрес. Токен сохраняется зашифрованным. Диктовка в чате Flow расшифровывает запись моделью, которая принимает аудио: выбранный OpenAI или Claude, а при выбранном Cursor — другое активное подключение OpenAI или Claude.
- Flow: плюс рядом с Flows в левом меню создаёт новый Flow и открывает редактирование. Список Flow — под пунктом Flows: клик открывает отображение, двойной клик переименовывает, троеточие открывает Edit. На странице отображения видны метка последней синхронизации, Sync и Edit; пустое отображение стоит по центру. В редакторе шапка пишет имя Flow → Edit; пока есть несохранённые изменения, справа в шапке стоит Save. Слева табы Data, Visualization и Instructions. У полосы слоёв нет нижней рамки, край уходит в градиент. Instructions — редактируемый markdown. Сайдбар, центр и чат разделены вертикальными рамками. Справа чат тянется до верха окна, нижняя рамка шапки продолжается под вкладками чата: при открытии редактора сразу есть один чат, New chat открывает новый диалог, старые остаются во вкладках. После первого ответа агента вкладка получает короткий заголовок и не шире 150px. Агент выбирается в композере до первого сообщения, без логотипа на кнопке. Поле ввода растёт по строкам до 250px. Ширину чата можно тянуть; минимум чата 420px. Если ширины не хватает, чат сдвигает колонку слоёв, таблица набора прокручивается по горизонтали.
- Jira: на странице Connections → Jira указать URL сайта (`https://….atlassian.net`), email аккаунта Atlassian и [API-токен](https://id.atlassian.com/manage-profile/security/api-tokens). Токен сохраняется зашифрованным; снимок issue пишется в локальную IndexedDB, статус синка виден на карточке подключения. Первый синк тянет доступные issue целиком, следующие — только изменившиеся после сохранённой метки.
- GitLab: на странице Connections → GitLab указать HTTPS-адрес сайта (`https://gitlab.com` или корпоративный `https://gitlab.example.com`) и personal access token со scope `read_api`. Токен сохраняется зашифрованным; репозитории, ветки, merge request'ы и пайплайны пишутся в локальную IndexedDB, статус синка виден на карточке подключения.
- Slack: на странице Connections → Slack указать HTTPS-адрес workspace (`https://your-workspace.slack.com`) и user token (`xoxp-…`) со scopes чтения каналов, истории, людей и поиска. Токен сохраняется зашифрованным; каналы и сообщения пишутся в локальную IndexedDB, статус синка виден на карточке подключения.
- Team: после подключений страница Team читает каталоги людей Jira, GitLab и Slack и показывает сматченные учётки.
- Slack OAuth (необязательно): создать приложение на [api.slack.com/apps](https://api.slack.com/apps), указать callback `${PUBLIC_URL}/api/connections/slack/oauth/callback`, user scopes из `docs/architecture/connectors.md`, записать `SLACK_CLIENT_ID` / `SLACK_CLIENT_SECRET` в `.env`.
- Jira OAuth (необязательно): создать 3LO-приложение в [Atlassian Developer Console](https://developer.atlassian.com/console/myapps/), указать callback `${PUBLIC_URL}/api/connections/jira/oauth/callback`, scopes `read:jira-work`, `read:jira-user`, `offline_access`, записать `ATLASSIAN_CLIENT_ID` / `ATLASSIAN_CLIENT_SECRET` и `CONNECTORS_ENCRYPTION_KEY` в `.env`.
