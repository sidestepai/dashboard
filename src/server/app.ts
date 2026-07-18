/**
 * Express application factory for the local BFF. Kept separate from the entry
 * point (index.ts) so tests can construct the app without binding a socket.
 */
import express, { type Express } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AppDeps } from './deps';
import { hostGuard } from './security/host-guard';
import { registerOAuthRoutes } from './oauth/flow';
import { registerApiRoutes } from './proxy/api-proxy';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_DIST = path.resolve(__dirname, '../../dist/client');

export function createApp(deps: AppDeps): Express {
  const app = express();
  app.disable('x-powered-by');

  // DNS-rebinding guard runs before body parsing so rebind probes are cheap.
  app.use(hostGuard(deps.config));
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  registerApiRoutes(app, deps);
  registerOAuthRoutes(app, deps);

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
