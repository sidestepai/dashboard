import { describe, it, expect, vi } from 'vitest';
import type { Request, Response } from 'express';
import { SessionManager, SESSION_COOKIE } from './session';

function cookieValue(sessions: SessionManager, sessionId: string): string {
  let header = '';
  const res = { setHeader: (_k: string, v: string) => (header = v) } as unknown as Response;
  sessions.setCookie(res, sessionId);
  return header;
}

function reqWithCookie(cookie: string): Request {
  return { headers: { cookie } } as unknown as Request;
}

describe('SessionManager', () => {
  it('round-trips a session through a signed cookie', () => {
    const sessions = new SessionManager('secret');
    const id = sessions.create();
    const cookie = cookieValue(sessions, id).split(';')[0];
    const resolved = sessions.fromRequest(reqWithCookie(cookie));
    expect(resolved?.id).toBe(id);
  });

  it('rejects a tampered signature', () => {
    const sessions = new SessionManager('secret');
    const id = sessions.create();
    const cookie = cookieValue(sessions, id).split(';')[0];
    const tampered = cookie.slice(0, -2) + 'xy';
    expect(sessions.fromRequest(reqWithCookie(tampered))).toBeNull();
  });

  it('sets a hardened cookie (HttpOnly, Secure, SameSite=Strict, Path=/)', () => {
    const sessions = new SessionManager('secret');
    const header = cookieValue(sessions, sessions.create());
    expect(header).toContain(`${SESSION_COOKIE}=`);
    expect(header).toMatch(/HttpOnly/i);
    expect(header).toMatch(/Secure/i);
    expect(header).toMatch(/SameSite=Strict/i);
    expect(header).toMatch(/Path=\//i);
  });

  it('evicts a session past its absolute lifetime', () => {
    vi.useFakeTimers();
    try {
      const sessions = new SessionManager('secret');
      const id = sessions.create();
      const cookie = cookieValue(sessions, id).split(';')[0];
      expect(sessions.fromRequest(reqWithCookie(cookie))?.id).toBe(id);
      // Advance beyond the 12h TTL.
      vi.advanceTimersByTime(13 * 60 * 60 * 1000);
      expect(sessions.fromRequest(reqWithCookie(cookie))).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('returns null when the session is unknown to the server', () => {
    const sessions = new SessionManager('secret');
    // Valid signature format but never created server-side.
    const other = new SessionManager('secret');
    const id = other.create();
    const cookie = cookieValue(other, id).split(';')[0];
    expect(sessions.fromRequest(reqWithCookie(cookie))).toBeNull();
  });
});
