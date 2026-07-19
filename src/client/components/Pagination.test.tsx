// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Pagination } from './Pagination';

describe('Pagination', () => {
  it('renders nothing when there is a single page', () => {
    const { container } = render(
      <Pagination curPage={1} hasPrev={false} hasNext={false} onPage={() => {}} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('disables the ends and advances/retreats on click', async () => {
    const onPage = vi.fn();
    render(<Pagination curPage={2} hasPrev hasNext onPage={onPage} total={120} />);
    expect(screen.getByText('Page 2')).toBeInTheDocument();
    expect(screen.getByText('120 total')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(onPage).toHaveBeenCalledWith(3);
    await userEvent.click(screen.getByRole('button', { name: 'Previous' }));
    expect(onPage).toHaveBeenCalledWith(1);
  });

  it('disables Previous on the first page and Next on the last', () => {
    const { rerender } = render(
      <Pagination curPage={1} hasPrev={false} hasNext onPage={() => {}} />,
    );
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled();

    rerender(<Pagination curPage={3} hasPrev hasNext={false} onPage={() => {}} />);
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
  });
});
