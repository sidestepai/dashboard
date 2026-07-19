// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createElement, type ReactNode } from 'react';
import { useApis } from './use-apis';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return createElement(QueryClientProvider, { client }, children);
}

afterEach(() => vi.unstubAllGlobals());

describe('useApis', () => {
  it('fetches the APIs for a group and returns the paginated items', async () => {
    let sentUrl = '';
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        sentUrl = url;
        return json({ curPage: 1, nextPage: null, prevPage: null, items: [{ id: 11, name: 'getUser', verb: 'GET' }] });
      }),
    );
    const { result } = renderHook(() => useApis(3, 7), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(sentUrl).toBe('/api/instance/workspace/3/apigroup/7/api?page=1&per_page=50');
    expect(result.current.data?.items[0].name).toBe('getUser');
  });

  it('stays idle when the group id is null', () => {
    const impl = vi.fn();
    vi.stubGlobal('fetch', impl);
    const { result } = renderHook(() => useApis(3, null), { wrapper });
    expect(result.current.fetchStatus).toBe('idle');
    expect(impl).not.toHaveBeenCalled();
  });
});
