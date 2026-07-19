/**
 * Authentication-state badge for an API. Public when the `auth` field is falsy;
 * otherwise Authenticated, naming the guarding auth table when it resolves.
 */
import { isAuthenticated, type ApiAuth } from '../lib/meta/types';
import { Chip } from './Chip';

export function AuthBadge({ auth, tableName }: { auth?: ApiAuth; tableName?: string | null }) {
  if (!isAuthenticated(auth)) return <Chip tone="muted">Public</Chip>;
  return (
    <Chip tone="accent" icon="🔒">
      {tableName ? `Auth · ${tableName}` : 'Authenticated'}
    </Chip>
  );
}

/** Flag for a table that can be used for authentication (a user table). */
export function AuthTableBadge() {
  return (
    <Chip tone="accent" icon="🔐">
      Auth table
    </Chip>
  );
}
