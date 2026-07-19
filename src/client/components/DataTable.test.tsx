// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { DataTable, formatCell } from './DataTable';
import { deriveColumns } from './TableContent';

describe('formatCell', () => {
  it('renders primitives, null, undefined, and objects distinctly', () => {
    expect(formatCell('hi')).toBe('hi');
    expect(formatCell(42)).toBe('42');
    expect(formatCell(null)).toBe('∅ null');
    expect(formatCell(undefined)).toBe('—');
    expect(formatCell({ a: 1 })).toBe('{"a":1}');
    expect(formatCell([1, 2])).toBe('[1,2]');
  });
});

describe('deriveColumns', () => {
  it('uses schema order and ensures id when rows carry it', () => {
    expect(deriveColumns([{ name: 'name', type: 'text' }], [{ id: 1, name: 'a' }])).toEqual([
      'id',
      'name',
    ]);
  });

  it('does not duplicate id when the schema already includes it', () => {
    expect(
      deriveColumns([{ name: 'id', type: 'int' }, { name: 'name', type: 'text' }], [{ id: 1 }]),
    ).toEqual(['id', 'name']);
  });

  it('falls back to the union of row keys with no schema', () => {
    expect(deriveColumns([], [{ id: 1, a: 1 }, { id: 2, b: 2 }])).toEqual(['id', 'a', 'b']);
  });
});

describe('DataTable', () => {
  it('renders headers and stringified cells read-only', () => {
    render(
      <DataTable
        columns={['id', 'meta', 'deleted_at']}
        rows={[{ id: 1, meta: { k: 'v' }, deleted_at: null }]}
      />,
    );
    expect(screen.getByRole('columnheader', { name: 'id' })).toBeInTheDocument();
    expect(screen.getByText('{"k":"v"}')).toBeInTheDocument();
    expect(screen.getByText('∅ null')).toBeInTheDocument();
    // No editable controls in the grid.
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
