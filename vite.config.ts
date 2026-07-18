import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// The BFF port the SPA proxies to in dev. Kept in sync with the server's
// APP_PORT default (src/server/config.ts). The OAuth redirect_uri is registered
// at this port, so it must stay stable.
const BFF_PORT = Number(process.env.APP_PORT ?? 4000);

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    // Same-origin in dev: the SPA only ever talks to the Vite origin, which
    // forwards BFF paths to the Node server. This keeps the session cookie
    // same-site and avoids any CORS configuration.
    proxy: {
      '/api': { target: `http://127.0.0.1:${BFF_PORT}`, changeOrigin: true },
      '/oauth': { target: `http://127.0.0.1:${BFF_PORT}`, changeOrigin: true },
    },
  },
  build: {
    outDir: 'dist/client',
    emptyOutDir: true,
  },
});
