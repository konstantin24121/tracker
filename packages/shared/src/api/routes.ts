/** Публичные пути HTTP API (как их видит браузер, через gateway). */
export const ApiRoutes = {
  health: '/api/health',
  auth: {
    googleStart: '/api/auth/google/start',
    googleCallback: '/api/auth/google/callback',
    refresh: '/api/auth/refresh',
    logout: '/api/auth/logout',
    me: '/api/auth/me',
  },
} as const;

/** Пути gateway, доступные без access-токена. */
export const PublicApiRoutes: readonly string[] = [
  ApiRoutes.health,
  ApiRoutes.auth.googleStart,
  ApiRoutes.auth.googleCallback,
  ApiRoutes.auth.refresh,
  ApiRoutes.auth.logout,
];
