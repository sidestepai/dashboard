// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AsyncSection } from './AsyncSection';

interface Data {
  items: number[];
}

function make(overrides: Partial<Parameters<typeof AsyncSection<Data>>[0]['query']> = {}) {
  return {
    isLoading: false,
    isError: false,
    error: null,
    data: { items: [1] } as Data,
    refetch: vi.fn(),
    ...overrides,
  };
}

describe('AsyncSection', () => {
  it('renders the loading indicator while data is undefined', () => {
    render(
      <AsyncSection query={make({ data: undefined })} emptyMessage="empty" loadingLabel="loading rows">
        {() => <div>content</div>}
      </AsyncSection>,
    );
    expect(screen.getByText('loading rows')).toBeInTheDocument();
  });

  it('renders a retryable error state on error', async () => {
    const refetch = vi.fn();
    render(
      <AsyncSection query={make({ isError: true, error: new Error('x'), refetch })} emptyMessage="empty">
        {() => <div>content</div>}
      </AsyncSection>,
    );
    expect(screen.getByRole('alert')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(refetch).toHaveBeenCalledOnce();
  });

  it('renders the empty state when isEmpty reports empty', () => {
    render(
      <AsyncSection
        query={make({ data: { items: [] } })}
        emptyMessage="nothing here"
        isEmpty={(d) => d.items.length === 0}
      >
        {() => <div>content</div>}
      </AsyncSection>,
    );
    expect(screen.getByText('nothing here')).toBeInTheDocument();
  });

  it('renders children with the resolved data', () => {
    render(
      <AsyncSection query={make()} emptyMessage="empty" isEmpty={(d) => d.items.length === 0}>
        {(data) => <div>rows: {data.items.length}</div>}
      </AsyncSection>,
    );
    expect(screen.getByText('rows: 1')).toBeInTheDocument();
  });
});
