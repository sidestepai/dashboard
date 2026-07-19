import { describe, it, expect, vi } from 'vitest';
import { createQueryClient } from './query-client';
import { ReauthError } from './api';
import { onReauthRequired } from './reauth-bus';

describe('createQueryClient', () => {
  it('does not retry ReauthError but retries other errors once', () => {
    const retry = createQueryClient().getDefaultOptions().queries?.retry;
    expect(typeof retry).toBe('function');
    const fn = retry as (count: number, error: unknown) => boolean;
    expect(fn(0, new ReauthError())).toBe(false);
    expect(fn(0, new Error('boom'))).toBe(true);
    expect(fn(1, new Error('boom'))).toBe(false);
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
