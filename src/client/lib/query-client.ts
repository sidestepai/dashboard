/**
 * TanStack Query client tuned for read-only metadata: no refetch-on-focus, a
 * short stale window, and a single retry that skips dead-session errors. When a
 * proxied call throws `ReauthError`, the query cache publishes a reauth signal
 * (via the bus) so the auth provider can flip the SPA to signed-out uniformly.
 */
import { QueryClient, QueryCache } from '@tanstack/react-query';
import { ReauthError } from './api';
import { emitReauthRequired } from './reauth-bus';

export function createQueryClient(): QueryClient {
  return new QueryClient({
    queryCache: new QueryCache({
      onError: (error) => {
        if (error instanceof ReauthError) emitReauthRequired();
      },
    }),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        retry: (failureCount, error) => !(error instanceof ReauthError) && failureCount < 1,
      },
    },
  });
}
