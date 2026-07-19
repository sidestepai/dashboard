/** The connected workspace id from the session, or null when unavailable. */
import { useAuth } from '../auth-context';

export function useWorkspaceId(): number | null {
  const { connection } = useAuth();
  return connection?.workspaceId ?? null;
}
