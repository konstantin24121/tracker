import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiRoutes, UserMatches, type UserMatchProfile } from '@tacker/shared';
import { apiRequest } from '../api/client.js';
import { peopleQueryKey } from '../connections/useConnections.js';

export const userMatchesQueryKey = ['auth', 'user-matches'] as const;

export function useUserMatches() {
  return useQuery({
    queryKey: userMatchesQueryKey,
    queryFn: () => apiRequest(ApiRoutes.auth.userMatches, UserMatches),
  });
}

export function useSaveUserMatches() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (matches: UserMatchProfile[]) =>
      apiRequest(ApiRoutes.auth.userMatches, UserMatches, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ type: 'users', matches } satisfies UserMatches),
      }),
    onSuccess: (data) => {
      queryClient.setQueryData(userMatchesQueryKey, data);
      void queryClient.invalidateQueries({ queryKey: peopleQueryKey });
    },
  });
}
