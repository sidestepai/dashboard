import { describe, it, expect } from 'vitest';
import { randomBase64Url, s256Challenge } from './pkce';

describe('pkce', () => {
  it('matches the RFC 7636 Appendix B S256 vector', async () => {
    const verifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
    expect(await s256Challenge(verifier)).toBe(
      'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
    );
  });

  it('produces URL-safe verifiers of the expected length', () => {
    const v = randomBase64Url(64);
    expect(v).not.toMatch(/[+/=]/);
    // 64 bytes -> ceil(64/3)*4 = 88 base64 chars, minus padding.
    expect(v.length).toBe(86);
  });

  it('produces distinct values each call', () => {
    expect(randomBase64Url(32)).not.toBe(randomBase64Url(32));
  });
});
