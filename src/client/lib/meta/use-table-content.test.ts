// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createElement, type ReactNode } from 'react';
import { useTableContent } from './use-table-content';

const json = (body: unknown) =>
  new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return createElement(QueryClientProvider, { client }, children);
}

afterEach(() => vi.unstubAllGlobals());

describe('useTableContent', () => {
  it('fetches a page of rows with page/per_page params', async () => {
    let sentUrl = '';
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        sentUrl = url;
        return json({ curPage: 2, nextPage: null, prevPage: 1, items: [{ id: 1 }], itemsTotal: 51 });
      }),
    );
    const { result } = renderHook(() => useTableContent(3, 9, 2), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(sentUrl).toBe('/api/instance/workspace/3/table/9/content?page=2&per_page=50');
    expect(result.current.data?.itemsTotal).toBe(51);
  });

  it('stays idle without a table id', () => {
    const impl = vi.fn();
    vi.stubGlobal('fetch', impl);
    const { result } = renderHook(() => useTableContent(3, null), { wrapper });
    expect(result.current.fetchStatus).toBe('idle');
    expect(impl).not.toHaveBeenCalled();
  });
});
