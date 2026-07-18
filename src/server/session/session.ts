/**
 * Local session management. The browser holds only an opaque, signed session id
 * in a `__Host-` cookie (HttpOnly, Secure, SameSite=Strict). Session state
 * (including any cached user identity) lives server-side, keyed by that id. No
 * Xano token ever reaches the browser (plan R5).
 *
 * `Secure` is set even in dev: browsers treat http://127.0.0.1 as a secure
 * context, so the cookie is still stored and sent over loopback.
 */
import { createHmac, timingSafeEqual, randomBytes } from 'node:crypto';
import { serialize, parse } from 'cookie';
import type { Request, Response } from 'express';
import type { Connection } from '../oauth/claims';

// Plain cookie name (no __Host- prefix): the prefix requires a true HTTPS
// origin and browsers may reject it over plain-HTTP loopback, even on
// 127.0.0.1. HttpOnly + Secure + SameSite=Strict still apply.
export const SESSION_COOKIE = 'sidestep_session';

/** Absolute session lifetime; expired sessions are evicted on access/create. */
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

export interface UserInfo {
  sub: string | number;
  name?: string;
  email?: string;
}

interface SessionData {
  createdAt: number;
  user?: UserInfo;
  connection?: Connection;
}

export class SessionManager {
  private readonly secret: string;
  private readonly sessions = new Map<string, SessionData>();

  constructor(secret: string) {
    this.secret = secret;
  }

  private sign(sessionId: string): string {
    return createHmac('sha256', this.secret).update(sessionId).digest('hex');
  }

  private verify(sessionId: string, sig: string): boolean {
    const expected = this.sign(sessionId);
    const a = Buffer.from(expected);
    const b = Buffer.from(sig);
    return a.length === b.length && timingSafeEqual(a, b);
  }

  /** Create a new server-side session and return its opaque id. */
  create(): string {
    this.sweep();
    const sessionId = randomBytes(32).toString('base64url');
    this.sessions.set(sessionId, { createdAt: Date.now() });
    return sessionId;
  }

  /** Evict sessions past their absolute lifetime so the map can't grow without
   *  bound in a long-running BFF (browser closes, re-auths, etc.). */
  private sweep(): void {
    const cutoff = Date.now() - SESSION_TTL_MS;
    for (const [id, data] of this.sessions) {
      if (data.createdAt <= cutoff) this.sessions.delete(id);
    }
  }

  /** Resolve the session for a request, or null if absent/invalid. */
  fromRequest(req: Request): { id: string; data: SessionData } | null {
    const header = req.headers.cookie;
    if (!header) return null;
    const raw = parse(header)[SESSION_COOKIE];
    if (!raw) return null;
    const dot = raw.lastIndexOf('.');
    if (dot < 0) return null;
    const sessionId = raw.slice(0, dot);
    const sig = raw.slice(dot + 1);
    if (!this.verify(sessionId, sig)) return null;
    const data = this.sessions.get(sessionId);
    if (!data) return null;
    if (Date.now() - data.createdAt > SESSION_TTL_MS) {
      this.sessions.delete(sessionId);
      return null;
    }
    return { id: sessionId, data };
  }

  setProfile(sessionId: string, user: UserInfo, connection: Connection): void {
    const data = this.sessions.get(sessionId);
    if (data) {
      data.user = user;
      data.connection = connection;
    }
  }

  destroy(sessionId: string): void {
    this.sessions.delete(sessionId);
  }

  /** Attach the signed session cookie to a response. */
  setCookie(res: Response, sessionId: string): void {
    const value = `${sessionId}.${this.sign(sessionId)}`;
    res.setHeader(
      'Set-Cookie',
      serialize(SESSION_COOKIE, value, {
        httpOnly: true,
        secure: true,
        sameSite: 'strict',
        path: '/',
      }),
    );
  }

  clearCookie(res: Response): void {
    res.setHeader(
      'Set-Cookie',
      serialize(SESSION_COOKIE, '', {
        httpOnly: true,
        secure: true,
        sameSite: 'strict',
        path: '/',
        maxAge: 0,
      }),
    );
  }
}
