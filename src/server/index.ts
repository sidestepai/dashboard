/**
 * BFF entry point. Loads config, builds the app, and binds to loopback only.
 * Binding to 127.0.0.1 (never 0.0.0.0) keeps the server unreachable from other
 * hosts on the network — it is a single-developer local tool.
 */
import { loadConfig } from './config';
import { createApp } from './app';

const config = loadConfig();
const app = createApp({ config });

app.listen(config.appPort, '127.0.0.1', () => {
  const mode = config.isProduction ? 'production' : 'development';
  // eslint-disable-next-line no-console
  console.log(
    `xanots BFF (${mode}) listening on http://127.0.0.1:${config.appPort}`,
  );
  // eslint-disable-next-line no-console
  console.log(`Xano master: ${config.xanoMasterUrl}`);
});
