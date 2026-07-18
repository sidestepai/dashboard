/**
 * Builds Xano master API URLs from the configured base. All master endpoints
 * live under the `api:master` group (e.g. `/api:master/oauth/token`).
 */
import type { AppConfig } from './config';

const API_GROUP = 'api:master';

/**
 * Join the master base URL with an API path segment.
 * @param path path under the master group, with or without a leading slash
 *   (e.g. `oauth/token` or `/instance`).
 */
export function masterUrl(config: AppConfig, path: string): string {
  const clean = path.replace(/^\/+/, '');
  return `${config.xanoMasterUrl}/${API_GROUP}/${clean}`;
}
