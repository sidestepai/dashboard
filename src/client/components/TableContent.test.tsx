// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TableContent } from './TableContent';
import type { SchemaColumn } from '../lib/meta/types';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const SCHEMA: SchemaColumn[] = [
  { name: 'id', type: 'int' },
  { name: 'name', type: 'text' },
];

function renderContent() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <TableContent workspaceId={3} tableId={9} schema={SCHEMA} />
    </QueryClientProvider>,
  );
}

afterEach(() => vi.unstubAllGlobals());

describe('TableContent', () => {
  it('renders a page of rows with a total and no edit affordances', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        json({
          curPage: 1,
          nextPage: 2,
          prevPage: null,
          itemsTotal: 51,
          items: [
            { id: 1, name: 'Ada' },
            { id: 2, name: null },
          ],
        }),
      ),
    );
    renderContent();
    expect(await screen.findByText('Ada')).toBeInTheDocument();
    expect(screen.getByText('∅ null')).toBeInTheDocument();
    expect(screen.getByText('51 total')).toBeInTheDocument();
    // R10: cells are not editable.
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('advances to the next page', async () => {
    const seen: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        seen.push(url);
        const page2 = url.includes('page=2');
        return json({
          curPage: page2 ? 2 : 1,
          nextPage: page2 ? null : 2,
          prevPage: page2 ? 1 : null,
          itemsTotal: 51,
          items: [{ id: page2 ? 51 : 1, name: page2 ? 'last' : 'first' }],
        });
      }),
    );
    renderContent();
    await screen.findByText('first');
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('last')).toBeInTheDocument();
    expect(seen.some((u) => u.includes('page=2'))).toBe(true);
  });

  it('shows an explicit empty state for a table with no rows', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json({ curPage: 1, nextPage: null, prevPage: null, itemsTotal: 0, items: [] })),
    );
    renderContent();
    expect(await screen.findByText(/this table has no rows/i)).toBeInTheDocument();
  });

  it('keeps pagination on an empty page reached via navigation (not trapped)', async () => {
    // Empty page but prevPage is set — the user must still be able to go back.
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        json({ curPage: 3, nextPage: null, prevPage: 2, itemsTotal: 40, items: [] }),
      ),
    );
    renderContent();
    expect(await screen.findByText(/no rows on this page/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Previous' })).toBeEnabled();
  });

  it('shows a reconnect-oriented error on a 403', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ error: 'forbidden' }, 403)));
    renderContent();
    expect(await screen.findByText(/access denied/i)).toBeInTheDocument();
  });
});
