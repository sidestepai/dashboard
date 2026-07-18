/**
 * Express application factory for the local BFF. Kept separate from the entry
 * point (index.ts) so tests can construct the app without binding a socket.
 *
 * Route wiring is layered in by feature units: the OAuth flow, session/token
 * lifecycle, and API proxy register their routers here. This file owns only the
 * cross-cutting middleware, the health check, and — in production — serving the
 * built SPA.
 */
import express, { type Express } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AppConfig } from './config';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_DIST = path.resolve(__dirname, '../../dist/client');

export interface AppDeps {
  config: AppConfig;
}

export function createApp(deps: AppDeps): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Production: serve the built SPA with a history fallback for client routes.
  if (deps.config.isProduction) {
    app.use(express.static(CLIENT_DIST));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/oauth')) {
        return next();
      }
      res.sendFile(path.join(CLIENT_DIST, 'index.html'));
    });
  }

  return app;
}
