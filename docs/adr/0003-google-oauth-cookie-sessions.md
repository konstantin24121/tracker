# ADR-0003: Вход только через Google, сессии в httpOnly cookie

- Статус: Accepted
- Дата: 2026-12-19

## Решение

- Вход — Google OIDC, Authorization Code + PKCE, проверка `id_token` по JWKS Google (без сторонних SDK, `jose` + `fetch`).
- Короткоживущий access JWT (15 мин, HS256) + долгоживущий opaque refresh-токен (30 дней, sha256 в БД, скользящее продление).
- Оба токена — в httpOnly cookie, `SameSite=Lax`; фронтенд и API на одном origin (прокси Vite в dev, reverse proxy в prod) → без CORS и без токенов в JS.

## Почему не localStorage / Bearer

Токен в JS доступен при XSS. Cookie + same-origin снимают проблему, а CSRF для мутаций закрывается `SameSite=Lax` (POST с чужого сайта cookie не получит).

## Последствия

- При разнесении фронта и API по разным доменам понадобится `SameSite=None; Secure` + CSRF-токен.
- Отзыв access-токена не мгновенный (до 15 мин); критичные операции проверяют активность сессии (`/auth/me` уже проверяет).
