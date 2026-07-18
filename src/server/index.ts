/**
 * BFF entry point. Loads config, builds dependencies and the app, and binds to
 * loopback only. Binding to 127.0.0.1 (never 0.0.0.0) keeps the server
 * unreachable from other hosts — it is a single-developer local tool.
 */
import { existsSync } from 'node:fs';
import { loadConfig } from './config';
import { buildDeps } from './deps';
import { createApp } from './app';

// Load a local .env (if present) before reading config. Shell-provided env
// vars still win — loadEnvFile only fills in what the file defines.
if (existsSync('.env')) {
  process.loadEnvFile('.env');
}

const config = loadConfig();
const deps = buildDeps(config);
const app = createApp(deps);

app.listen(config.appPort, '127.0.0.1', () => {
  const mode = config.isProduction ? 'production' : 'development';
  // eslint-disable-next-line no-console
  console.log(
    `sidestep BFF (${mode}) listening on http://127.0.0.1:${config.appPort}`,
  );
  // eslint-disable-next-line no-console
  console.log(`Xano master: ${config.xanoMasterUrl}`);
});
