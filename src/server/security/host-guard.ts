/**
 * DNS-rebinding guard. A local server is reachable by any browser tab; an
 * attacker page on evil.com that resolves to 127.0.0.1 could otherwise drive
 * the BFF. Reject any request whose Host header isn't our loopback origin.
 */
import type { RequestHandler } from 'express';
import type { AppConfig } from '../config';

export function hostGuard(config: AppConfig): RequestHandler {
  const allowed = new Set([
    `127.0.0.1:${config.appPort}`,
    `localhost:${config.appPort}`,
  ]);
  return (req, res, next) => {
    const host = req.headers.host;
    if (!host || !allowed.has(host)) {
      res.status(403).json({ error: 'forbidden_host' });
      return;
    }
    next();
  };
}
