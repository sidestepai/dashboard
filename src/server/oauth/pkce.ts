/**
 * PKCE (RFC 7636) + CSRF-state helpers, run server-side in the BFF. Ported from
 * the cloud-frontend reference (auth/services/pkce.util.ts) to Node's WebCrypto
 * globals so the same RFC 7636 Appendix B vectors verify here.
 *
 * Correctness is security-critical: a weak verifier or a broken S256 challenge
 * silently undermines the whole flow.
 */

/** Base64url-encode a buffer per RFC 7636 §4 (no padding, URL-safe alphabet). */
export function base64UrlEncode(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  bytes.forEach((b) => (binary += String.fromCharCode(b)));
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Cryptographically-random base64url string from `byteLen` random bytes. */
export function randomBase64Url(byteLen: number): string {
  const bytes = new Uint8Array(byteLen);
  crypto.getRandomValues(bytes);
  return base64UrlEncode(bytes.buffer);
}

/** S256 code challenge (RFC 7636 §4.2): base64url(SHA-256(verifier)). */
export async function s256Challenge(verifier: string): Promise<string> {
  const data = new TextEncoder().encode(verifier);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return base64UrlEncode(digest);
}
