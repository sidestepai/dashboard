/**
 * Render boundary for a TanStack Query result: shows a loading indicator while
 * pending, a retryable error panel on failure, an empty state when the resolved
 * data is empty, and otherwise the children with the data. Centralizes the
 * loading/error/empty branch that every read pane would otherwise repeat.
 */
import type { ReactNode } from 'react';
import { Loading } from './Loading';
import { EmptyState } from './EmptyState';
import { ErrorState } from './ErrorState';

interface QueryLike<T> {
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  data: T | undefined;
  refetch: () => unknown;
}

export function AsyncSection<T>({
  query,
  emptyMessage,
  loadingLabel,
  isEmpty,
  children,
}: {
  query: QueryLike<T>;
  emptyMessage: string;
  loadingLabel?: string;
  /** Treat resolved data as empty (defaults to "no data"). */
  isEmpty?: (data: T) => boolean;
  children: (data: T) => ReactNode;
}) {
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  // Undefined data means the query is still resolving (loading, or disabled
  // while the workspace id is not yet known) — not empty.
  if (query.data === undefined) return <Loading label={loadingLabel} />;
  if (isEmpty?.(query.data)) return <EmptyState message={emptyMessage} />;
  return <>{children(query.data)}</>;
}
