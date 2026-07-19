// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createElement, type ReactNode } from 'react';
import { useTables } from './use-tables';
import { useTableDetail } from './use-table-detail';

const json = (body: unknown) =>
  new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return createElement(QueryClientProvider, { client }, children);
}

afterEach(() => vi.unstubAllGlobals());

describe('useTables', () => {
  it('fetches the workspace tables list', async () => {
    let sentUrl = '';
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        sentUrl = url;
        return json({ curPage: 1, nextPage: null, prevPage: null, items: [{ id: 2, name: 'user' }] });
      }),
    );
    const { result } = renderHook(() => useTables(3), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(sentUrl).toBe('/api/instance/workspace/3/table?page=1&per_page=50');
    expect(result.current.data?.items[0].name).toBe('user');
  });

  it('stays idle without a workspace id', () => {
    const impl = vi.fn();
    vi.stubGlobal('fetch', impl);
    const { result } = renderHook(() => useTables(null), { wrapper });
    expect(result.current.fetchStatus).toBe('idle');
    expect(impl).not.toHaveBeenCalled();
  });
});

describe('useTableDetail', () => {
  it('fetches a single table by id', async () => {
    let sentUrl = '';
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        sentUrl = url;
        return json({ id: 2, name: 'user', schema: [], index: [] });
      }),
    );
    const { result } = renderHook(() => useTableDetail(3, 2), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(sentUrl).toBe('/api/instance/workspace/3/table/2');
    expect(result.current.data?.name).toBe('user');
  });
});
