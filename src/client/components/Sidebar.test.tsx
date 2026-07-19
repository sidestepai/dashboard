// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Sidebar } from './Sidebar';

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Sidebar />
    </MemoryRouter>,
  );
}

describe('Sidebar', () => {
  it('renders the primary nav links', () => {
    renderAt('/');
    expect(screen.getByRole('link', { name: 'Overview' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'APIs' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Tables' })).toBeInTheDocument();
  });

  it('marks the active pane from the current route', () => {
    renderAt('/apis');
    expect(screen.getByRole('link', { name: 'APIs' })).toHaveClass('bg-slate-800');
    expect(screen.getByRole('link', { name: 'Overview' })).not.toHaveClass('bg-slate-800');
  });

  it('keeps Overview inactive on a sub-route (end match)', () => {
    renderAt('/tables/5');
    expect(screen.getByRole('link', { name: 'Overview' })).not.toHaveClass('bg-slate-800');
    expect(screen.getByRole('link', { name: 'Tables' })).toHaveClass('bg-slate-800');
  });
});
