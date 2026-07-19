/**
 * Tiny module-level pub/sub so the data layer can signal "the session is dead"
 * without importing the auth context (which would be circular). The query
 * client publishes when a proxied call throws `ReauthError`; the auth provider
 * subscribes and flips state to anonymous.
 */
type Listener = () => void;

const listeners = new Set<Listener>();

/** Subscribe to reauth-required signals. Returns an unsubscribe function. */
export function onReauthRequired(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Signal that the session is dead and the SPA should return to signed-out. */
export function emitReauthRequired(): void {
  for (const fn of [...listeners]) fn();
}
