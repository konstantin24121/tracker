import { useQuery } from '@tanstack/react-query';
import { ApiRoutes, MeResponse } from '@tacker/shared';
import { ApiError, apiRequest } from '../api/client';

export const meQueryKey = ['auth', 'me'] as const;

/** `data === null` — пользователь не авторизован. */
export function useMe() {
  return useQuery({
    queryKey: meQueryKey,
    queryFn: async () => {
      try {
        const { user } = await apiRequest(ApiRoutes.auth.me, MeResponse);
        return user;
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }
    },
    staleTime: 5 * 60 * 1000,
  });
}
