import { describe, it, expect } from 'vitest';
import { loadConfig, redirectUri, ConfigError } from './config';
import { masterUrl } from './xano';

describe('loadConfig', () => {
  it('returns defaults when env is unset', () => {
    const cfg = loadConfig({});
    expect(cfg.appPort).toBe(4000);
    expect(cfg.storeMode).toBe('file');
    expect(cfg.xanoMasterUrl).toBe('https://app.xano.com');
    expect(cfg.isProduction).toBe(false);
    expect(cfg.sessionSecret.length).toBeGreaterThan(0);
  });

  it('throws a descriptive error when XANO_MASTER_URL is not a valid URL', () => {
    expect(() => loadConfig({ XANO_MASTER_URL: 'not a url' })).toThrow(ConfigError);
  });

  it('throws when XANO_MASTER_URL is not http(s)', () => {
    expect(() => loadConfig({ XANO_MASTER_URL: 'ftp://example.com' })).toThrow(
      /http\(s\)/,
    );
  });

  it('throws when APP_PORT is non-numeric', () => {
    expect(() => loadConfig({ APP_PORT: 'abc' })).toThrow(ConfigError);
  });

  it('throws when APP_PORT is out of range', () => {
    expect(() => loadConfig({ APP_PORT: '70000' })).toThrow(ConfigError);
  });

  it('strips a trailing slash from XANO_MASTER_URL', () => {
    const cfg = loadConfig({ XANO_MASTER_URL: 'https://x.example.com/' });
    expect(cfg.xanoMasterUrl).toBe('https://x.example.com');
  });

  it('builds the loopback redirect at the configured port', () => {
    const cfg = loadConfig({ APP_PORT: '4100' });
    expect(redirectUri(cfg)).toBe('http://127.0.0.1:4100/oauth/callback');
  });
});

describe('masterUrl', () => {
  it('builds an api:master path for a base without trailing slash', () => {
    const cfg = loadConfig({ XANO_MASTER_URL: 'https://app.xano.com' });
    expect(masterUrl(cfg, 'oauth/token')).toBe(
      'https://app.xano.com/api:master/oauth/token',
    );
  });

  it('builds an api:master path for a base with trailing slash and leading-slash path', () => {
    const cfg = loadConfig({ XANO_MASTER_URL: 'https://app.xano.com/' });
    expect(masterUrl(cfg, '/instance')).toBe(
      'https://app.xano.com/api:master/instance',
    );
  });
});
