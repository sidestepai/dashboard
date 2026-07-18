import { describe, it, expect, vi } from 'vitest';
import { Discovery } from './discovery';
import { loadConfig } from '../config';

const config = loadConfig({ XANO_MASTER_URL: 'https://app.dev.xano.com', APP_PORT: '4000' });

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('Discovery', () => {
  it('uses the declared authorization_endpoint from the metadata doc', async () => {
    const fetchImpl = vi.fn(async () =>
      json({
        authorization_endpoint: 'https://app.dev.xano.com/oauth2/authorize',
        token_endpoint: 'https://app.dev.xano.com/api:master/oauth/token',
        registration_endpoint: 'https://app.dev.xano.com/api:master/oauth/register',
        revocation_endpoint: 'https://app.dev.xano.com/api:master/oauth/revoke',
        userinfo_endpoint: 'https://app.dev.xano.com/api:master/oauth/userinfo',
      }),
    );
    const d = new Discovery(config, fetchImpl as unknown as typeof fetch);
    const meta = await d.get();
    expect(meta.authorization_endpoint).toBe('https://app.dev.xano.com/oauth2/authorize');
    expect(meta.token_endpoint).toBe('https://app.dev.xano.com/api:master/oauth/token');
  });

  it('caches after the first fetch', async () => {
    const fetchImpl = vi.fn(async () => json({ authorization_endpoint: 'https://x/oauth2/authorize' }));
    const d = new Discovery(config, fetchImpl as unknown as typeof fetch);
    await d.get();
    await d.get();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('falls back to single-origin endpoints when discovery is unreachable', async () => {
    const fetchImpl = vi.fn(async () => json({ error: 'nope' }, 500));
    const d = new Discovery(config, fetchImpl as unknown as typeof fetch);
    const meta = await d.get();
    expect(meta.authorization_endpoint).toBe('https://app.dev.xano.com/oauth2/authorize');
    expect(meta.registration_endpoint).toBe('https://app.dev.xano.com/api:master/oauth/register');
  });

  it('short-circuits when a preset is supplied (no fetch)', async () => {
    const fetchImpl = vi.fn();
    const preset = {
      issuer: 'https://preset',
      authorization_endpoint: 'https://preset/oauth2/authorize',
      token_endpoint: 'https://preset/token',
      registration_endpoint: 'https://preset/register',
      revocation_endpoint: 'https://preset/revoke',
      userinfo_endpoint: 'https://preset/userinfo',
    };
    const d = new Discovery(config, fetchImpl as unknown as typeof fetch, preset);
    expect((await d.get()).authorization_endpoint).toBe('https://preset/oauth2/authorize');
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
