# Авторизация

Единственный способ входа — **Google OAuth 2.0 / OpenID Connect** (Authorization Code + PKCE). Реализация: `apps/auth-service`, проверка на входе: `apps/gateway`.

## Вход

```mermaid
sequenceDiagram
  participant B as Браузер
  participant G as gateway
  participant A as auth-service
  participant GO as Google
  B->>G: GET /api/auth/google/start?returnTo=/
  G->>A: GET /auth/google/start
  A-->>B: 302 → accounts.google.com + cookie tacker_oauth (state, nonce, PKCE verifier; подписан)
  B->>GO: согласие
  GO-->>B: 302 → /api/auth/google/callback?code&state
  B->>G: GET /api/auth/google/callback
  G->>A: проксирование
  A->>GO: POST token (code + code_verifier)
  GO-->>A: id_token
  A->>A: проверка id_token (JWKS, iss, aud, nonce, email_verified), upsert user, создать session
  A-->>B: 302 → returnTo + cookies tacker_at, tacker_rt
```

## Токены и cookie

| Cookie         | Что                                               | Срок                     | Path               | Флаги                                    |
| -------------- | ------------------------------------------------- | ------------------------ | ------------------ | ---------------------------------------- |
| `tacker_at`    | Access JWT (HS256): `sub`=userId, `sid`=sessionId | 15 мин                   | `/`                | HttpOnly, SameSite=Lax, Secure при https |
| `tacker_rt`    | Refresh-токен (случайные 32 байта)                | 30 дней, скользящее окно | `/api/auth`        | то же                                    |
| `tacker_oauth` | state/nonce/verifier на время входа               | 10 мин                   | `/api/auth/google` | то же + подпись                          |

- В БД хранится только `sha256(refresh)`; коллекция `sessions` имеет TTL-индекс по `expiresAt`.
- `POST /api/auth/refresh` продлевает сессию и выдаёт новый access-токен. Ротация refresh-токена не делается сознательно (гонки между вкладками); при необходимости — добавить с grace-периодом.
- `POST /api/auth/logout` отзывает сессию (`revokedAt`). Access-токен формально жив до 15 мин, но `GET /api/auth/me` проверяет активность сессии, а фронтенд после logout сбрасывает состояние.
- Фронтенд (`apps/app/src/api/client.ts`) на 401 один раз вызывает refresh (с дедупликацией параллельных запросов) и повторяет запрос.

## Ручные матчи людей

`GET /api/auth/user-matches` и `PUT /api/auth/user-matches` читают и заменяют синглтон текущего пользователя в коллекции `user_matches` (`type: 'users'`). В профиле хранятся email, выбранная аватарка и id учёток источников.

## Доверие между сервисами

- Gateway проверяет `tacker_at` (подпись `JWT_SECRET`, iss/aud/exp) для всех путей, кроме `PublicApiRoutes` (`packages/shared/src/api/routes.ts`).
- Gateway **всегда удаляет** входящие `x-tacker-user-id` / `x-tacker-session-id` и проставляет свои. Внутренние сервисы читают идентичность через `readInternalIdentity()` (`packages/service-kit`).
- Поэтому внутренние сервисы **не должны быть доступны** извне (в dev слушают `127.0.0.1`).
- `JWT_SECRET` общий для auth-service и gateway. При появлении сервисов вне доверенной сети — перейти на асимметричные ключи (auth подписывает RS256/EdDSA, остальные проверяют по JWKS).

## Ограничения доступа

- `ALLOWED_EMAIL_DOMAINS` — если задан, вход разрешён только с этих доменов.
- Требуется `email_verified=true` в id_token.
- `returnTo` принимается только как относительный путь (защита от open redirect).

## Настройка Google OAuth Client

1. [Google Cloud Console → APIs & Services → Credentials](https://console.cloud.google.com/apis/credentials) → Create credentials → OAuth client ID → **Web application**.
2. Authorized JavaScript origins: `http://localhost:5280`.
3. Authorized redirect URIs: `http://localhost:5280/api/auth/google/callback` (в проде — `${PUBLIC_URL}/api/auth/google/callback`).
4. OAuth consent screen: scopes `openid`, `email`, `profile`. Для внутреннего использования — тип Internal (Google Workspace) или добавить тестовых пользователей.
5. Записать `GOOGLE_CLIENT_ID` и `GOOGLE_CLIENT_SECRET` в `.env`, перезапустить `npm run dev`.

## Коды ошибок входа

Передаются во фронтенд как `/login?authError=<code>`, список — `AuthErrorCode` в `packages/shared/src/auth/contracts.ts`.
