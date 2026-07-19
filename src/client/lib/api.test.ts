// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { instanceGet, instancePost, ReauthError } from './api';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

afterEach(() => vi.unstubAllGlobals());

describe('instancePost', () => {
  it('posts to the proxied instance path with the CSRF header and JSON body', async () => {
    let sentUrl = '';
    let sentInit: RequestInit | undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        sentUrl = url;
        sentInit = init;
        return json({ items: [] });
      }),
    );
    await instancePost('workspace/3/table/9/content/search', { page: 1 });
    expect(sentUrl).toBe('/api/instance/workspace/3/table/9/content/search');
    expect(sentInit?.method).toBe('POST');
    expect((sentInit?.headers as Record<string, string>)['x-sidestep']).toBe('1');
    expect(sentInit?.body).toBe(JSON.stringify({ page: 1 }));
  });

  it('strips leading slashes from the path', async () => {
    let sentUrl = '';
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        sentUrl = url;
        return json({});
      }),
    );
    await instancePost('/workspace/3/table');
    expect(sentUrl).toBe('/api/instance/workspace/3/table');
  });
});

describe('reauth handling', () => {
  it('throws ReauthError on a reauth_required 401', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ error: 'reauth_required' }, 401)));
    await expect(instanceGet('workspace/3/table')).rejects.toBeInstanceOf(ReauthError);
  });

  it('throws a generic error on other failures', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ error: 'upstream_error' }, 502)));
    await expect(instanceGet('workspace/3/table')).rejects.not.toBeInstanceOf(ReauthError);
  });
});
