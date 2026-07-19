// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createElement, type ReactNode } from 'react';
import { useApiDetail } from './use-api-detail';

const json = (body: unknown) =>
  new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return createElement(QueryClientProvider, { client }, children);
}

afterEach(() => vi.unstubAllGlobals());

describe('useApiDetail', () => {
  it('fetches a single API by group and id', async () => {
    let sentUrl = '';
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        sentUrl = url;
        return json({ id: 11, name: 'getUser', verb: 'GET' });
      }),
    );
    const { result } = renderHook(() => useApiDetail(3, 7, 11), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(sentUrl).toBe('/api/instance/workspace/3/apigroup/7/api/11');
    expect(result.current.data?.name).toBe('getUser');
  });

  it('stays idle when the api id is null', () => {
    const impl = vi.fn();
    vi.stubGlobal('fetch', impl);
    const { result } = renderHook(() => useApiDetail(3, 7, null), { wrapper });
    expect(result.current.fetchStatus).toBe('idle');
    expect(impl).not.toHaveBeenCalled();
  });
});
