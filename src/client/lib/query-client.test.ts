import { describe, it, expect, vi } from 'vitest';
import { createQueryClient } from './query-client';
import { ApiError, ReauthError } from './api';
import { onReauthRequired } from './reauth-bus';

describe('createQueryClient', () => {
  it('retries transient errors once but not dead-session or permanent 4xx errors', () => {
    const retry = createQueryClient().getDefaultOptions().queries?.retry;
    expect(typeof retry).toBe('function');
    const fn = retry as (count: number, error: unknown) => boolean;
    // Dead session: never retry.
    expect(fn(0, new ReauthError())).toBe(false);
    // Permanent client errors (403 scope, 404 not found): fail fast.
    expect(fn(0, new ApiError(403))).toBe(false);
    expect(fn(0, new ApiError(404))).toBe(false);
    // Transient server / network errors: one retry.
    expect(fn(0, new ApiError(502))).toBe(true);
    expect(fn(0, new Error('network'))).toBe(true);
    expect(fn(1, new Error('network'))).toBe(false);
  });

  it('publishes a reauth signal when a query errors with ReauthError', () => {
    const client = createQueryClient();
    const seen = vi.fn();
    const off = onReauthRequired(seen);
    const onError = client.getQueryCache().config.onError;
    onError?.(new ReauthError(), {} as never);
    expect(seen).toHaveBeenCalledOnce();
    // A non-reauth error does not signal.
    onError?.(new Error('boom'), {} as never);
    expect(seen).toHaveBeenCalledOnce();
    off();
  });
});
