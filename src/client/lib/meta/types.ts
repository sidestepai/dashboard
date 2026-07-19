/**
 * DTOs for the Xano meta API's *read* projections (the `output/*.yaml` shapes),
 * as returned through the BFF proxy. These intentionally mirror the meta API,
 * not `@sidestep/core`'s authoring defs — the read shapes carry server-assigned
 * fields (`id`, `created_at`, `guid`, processed `schema`, pagination) that the
 * authoring types don't have.
 */

/** Standard paginated list wrapper returned by meta list endpoints. */
export interface Paginated<T> {
  curPage: number;
  nextPage: number | null;
  prevPage: number | null;
  items: T[];
}

/** Content browse wrapper — a paginated list plus row totals. */
export interface ContentPage<Row = TableRow> extends Paginated<Row> {
  itemsReceived?: number;
  itemsTotal?: number;
}

export type HttpVerb = 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH' | 'HEAD';

/** API group ("app"). */
export interface ApiGroup {
  id: number;
  created_at?: number | string;
  updated_at?: number | string;
  name: string;
  description?: string;
  guid?: string;
  branch?: string;
  canonical?: string;
  swagger?: boolean;
  tag?: string[];
}

/** A declared input on an API endpoint. */
export interface ApiInput {
  name: string;
  type?: string;
  required?: boolean;
  nullable?: boolean;
}

/** Cache configuration on an API endpoint. */
export interface ApiCache {
  active?: boolean;
  ttl?: number;
  [key: string]: unknown;
}

/**
 * An API endpoint ("query"). The `auth` field is the authentication state: a
 * falsy value means public; a truthy value references the auth table guarding
 * the endpoint (see `authTableId`).
 */
export interface Api {
  id: number;
  created_at?: number | string;
  updated_at?: number | string;
  name: string;
  description?: string;
  guid?: string;
  verb: HttpVerb;
  auth?: ApiAuth;
  cache?: ApiCache;
  input?: ApiInput[];
  tag?: string[];
}

/** Auth reference on an API. Meta reads return a scalar table id or `false`;
 * runtime/history surfaces sometimes nest it as `{ dbo: <id> }`. */
export type ApiAuth = number | boolean | null | { dbo?: number | null };

/**
 * Normalize the many shapes of an API's `auth` field to the referenced auth
 * table id, or `null` when the endpoint is public / unresolvable.
 */
export function authTableId(auth: ApiAuth | undefined): number | null {
  if (auth == null || auth === false || auth === true) return null;
  if (typeof auth === 'number') return auth > 0 ? auth : null;
  if (typeof auth === 'object' && typeof auth.dbo === 'number') {
    return auth.dbo > 0 ? auth.dbo : null;
  }
  return null;
}

/** Whether an API requires authentication (its `auth` field is truthy). */
export function isAuthenticated(auth: ApiAuth | undefined): boolean {
  if (auth == null || auth === false) return false;
  if (typeof auth === 'object') return authTableId(auth) != null;
  return Boolean(auth);
}

/** A database table (list projection). */
export interface Table {
  id: number;
  created_at?: number | string;
  updated_at?: number | string;
  name: string;
  description?: string;
  guid?: string;
  /** Whether this table can be used for authentication (an "auth table"). */
  auth?: boolean;
  tag?: string[];
}

/** A single schema column. */
export interface SchemaColumn {
  name: string;
  type: string;
  description?: string;
  nullable?: boolean;
  required?: boolean;
  default?: unknown;
  list?: boolean;
  /** Enum values, for enum-typed columns. */
  values?: string[];
  /** Nested columns, for object/child types. */
  children?: SchemaColumn[];
  [key: string]: unknown;
}

/** A table index. */
export interface TableIndex {
  name?: string;
  type?: string;
  lang?: string;
  fields?: Array<{ name: string; op?: string }>;
}

/** A table with its full schema + indexes (detail projection). */
export interface TableDetail extends Table {
  schema?: SchemaColumn[];
  index?: TableIndex[];
}

/** A content row — dynamic per table, always with an `id`. */
export type TableRow = Record<string, unknown> & { id?: number | string };
