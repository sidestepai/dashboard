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
  // Browsers omit the port from the Host header on the default ports, so accept
  // the bare host when running on 80/443.
  if (config.appPort === 80 || config.appPort === 443) {
    allowed.add('127.0.0.1');
    allowed.add('localhost');
  }
  return (req, res, next) => {
    const host = req.headers.host;
    if (!host || !allowed.has(host)) {
      res.status(403).json({ error: 'forbidden_host' });
      return;
    }
    next();
  };
}
