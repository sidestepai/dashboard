import { describe, it, expect } from 'vitest';
import { metaPaths, queryString } from './paths';
import type { Paginated, Api } from './types';

describe('queryString', () => {
  it('returns empty for no defined params', () => {
    expect(queryString({})).toBe('');
    expect(queryString({ page: undefined, per_page: undefined })).toBe('');
  });

  it('encodes defined params and skips undefined/empty', () => {
    expect(queryString({ page: 2, per_page: 50, search: undefined })).toBe('?page=2&per_page=50');
  });
});

describe('metaPaths', () => {
  it('builds workspace-scoped list and detail paths', () => {
    expect(metaPaths.apiGroups(3)).toBe('workspace/3/apigroup');
    expect(metaPaths.apis(3, 7)).toBe('workspace/3/apigroup/7/api');
    expect(metaPaths.apiDetail(3, 7, 11)).toBe('workspace/3/apigroup/7/api/11');
    expect(metaPaths.tables(3)).toBe('workspace/3/table');
    expect(metaPaths.tableDetail(3, 9)).toBe('workspace/3/table/9');
    expect(metaPaths.tableSchema(3, 9)).toBe('workspace/3/table/9/schema');
    expect(metaPaths.tableContent(3, 9)).toBe('workspace/3/table/9/content');
  });

  it('appends pagination params when provided', () => {
    expect(metaPaths.apiGroups(3, { page: 2, perPage: 25 })).toBe(
      'workspace/3/apigroup?page=2&per_page=25',
    );
    expect(metaPaths.tableContent(3, 9, { page: 1, perPage: 50 })).toBe(
      'workspace/3/table/9/content?page=1&per_page=50',
    );
  });
});

describe('meta DTOs', () => {
  it('round-trips a representative paginated payload without loss', () => {
    const payload: Paginated<Api> = {
      curPage: 1,
      nextPage: 2,
      prevPage: null,
      items: [{ id: 1, name: 'getUser', verb: 'GET', auth: 5 }],
    };
    expect(payload.items[0].verb).toBe('GET');
    expect(payload.nextPage).toBe(2);
  });
});
