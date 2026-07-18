/**
 * Auth middleware. Rejects requests without a valid local session with a
 * machine-readable `reauth_required` signal the SPA uses to bounce to login.
 */
import type { RequestHandler } from 'express';
import type { SessionManager } from './session';

export interface AuthedLocals {
  sessionId: string;
}

export function requireAuth(sessions: SessionManager): RequestHandler {
  return (req, res, next) => {
    const session = sessions.fromRequest(req);
    if (!session) {
      res.status(401).json({ error: 'reauth_required' });
      return;
    }
    (res.locals as AuthedLocals).sessionId = session.id;
    next();
  };
}
