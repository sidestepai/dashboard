// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AuthBadge } from './AuthBadge';

describe('AuthBadge', () => {
  it('renders Public for a falsy auth field', () => {
    render(<AuthBadge auth={false} />);
    expect(screen.getByText('Public')).toBeInTheDocument();
    render(<AuthBadge auth={0} />);
    expect(screen.getAllByText('Public').length).toBe(2);
  });

  it('names the auth table when resolved', () => {
    render(<AuthBadge auth={5} tableName="user" />);
    expect(screen.getByText('Auth · user')).toBeInTheDocument();
  });

  it('falls back to Authenticated without a name', () => {
    render(<AuthBadge auth={5} tableName={null} />);
    expect(screen.getByText('Authenticated')).toBeInTheDocument();
  });

  it('treats the { dbo } object shape as authenticated', () => {
    render(<AuthBadge auth={{ dbo: 3 }} tableName="admins" />);
    expect(screen.getByText('Auth · admins')).toBeInTheDocument();
  });
});
