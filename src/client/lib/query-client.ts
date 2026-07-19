/**
 * TanStack Query client tuned for read-only metadata: no refetch-on-focus, a
 * short stale window, and a single retry that skips dead-session errors. When a
 * proxied call throws `ReauthError`, the query cache publishes a reauth signal
 * (via the bus) so the auth provider can flip the SPA to signed-out uniformly.
 */
import { QueryClient, QueryCache } from '@tanstack/react-query';
import { ApiError, ReauthError } from './api';
import { emitReauthRequired } from './reauth-bus';

/** Retry once on transient failures only. A dead session or a permanent client
 * error (4xx — e.g. 403 insufficient scope, 404 not found) will not recover on
 * retry, so fail fast and let the UI show the error immediately. */
function shouldRetry(failureCount: number, error: unknown): boolean {
  if (error instanceof ReauthError) return false;
  if (error instanceof ApiError && error.status >= 400 && error.status < 500) return false;
  return failureCount < 1;
}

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
        retry: shouldRetry,
      },
    },
  });
}
