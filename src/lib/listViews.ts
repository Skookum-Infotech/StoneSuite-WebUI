// What a saved view of a list page remembers (its search, sort and, where the
// page has them, filters) and how a stored value is checked before it is used.
// Storage itself is lib/savedViews.

import type { ListSortDir } from '@/hooks/useListUrlState';

export interface ListViewState<F extends string = string> {
  term: string;
  sortBy: F;
  sortDir: ListSortDir;
}

export type FilteredListViewState<F extends string, X extends object> = ListViewState<F> & { filters: X };

export interface ListViewConfig<S extends ListViewState> {
  /** Key the page's views are stored under. */
  page: string;
  /** Whether a stored value is a view this page can apply. */
  isState: (value: unknown) => value is S;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isBaseState(value: unknown, sortFields: readonly string[]): value is Record<string, unknown> {
  return (
    isPlainObject(value) &&
    typeof value.term === 'string' &&
    typeof value.sortBy === 'string' && sortFields.includes(value.sortBy) &&
    (value.sortDir === 'asc' || value.sortDir === 'desc')
  );
}

/** The view state a config accepts. */
export type ViewOf<C> = C extends ListViewConfig<infer S> ? S : never;

/** Views of a list that has a search and a sort and no filters. */
export function listViews<F extends string>(
  page: string,
  sortFields: readonly F[],
): ListViewConfig<ListViewState<F>> {
  return {
    page,
    isState: (value: unknown): value is ListViewState<F> => isBaseState(value, sortFields),
  };
}

/**
 * Views of a list that also has filters. `empty` is the list's cleared filter
 * state and defines what a stored one must look like: every key present with the
 * same type, and a nested object holding only strings (custom fields). A key in
 * `numberKeys` is cleared as '' but holds a number once chosen.
 */
export function filteredListViews<F extends string, X extends object>(
  page: string,
  sortFields: readonly F[],
  empty: X,
  numberKeys: readonly (keyof X & string)[] = [],
): ListViewConfig<FilteredListViewState<F, X>> {
  function isFilters(value: unknown): boolean {
    if (!isPlainObject(value)) return false;
    return Object.entries(empty).every(([key, blank]) => {
      const stored = value[key];
      if (isPlainObject(blank)) {
        return isPlainObject(stored) && Object.values(stored).every((v) => typeof v === 'string');
      }
      if (typeof stored === 'number') {
        return typeof blank === 'number' || (numberKeys as readonly string[]).includes(key);
      }
      return typeof stored === typeof blank;
    });
  }
  return {
    page,
    isState: (value: unknown): value is FilteredListViewState<F, X> =>
      isBaseState(value, sortFields) && isFilters(value.filters),
  };
}

/** JSON with object keys in a fixed order, so equal filters compare equal. */
function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) =>
    isPlainObject(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b))) : v,
  ) ?? '';
}

/** Whether two views describe the same screen (search compared as typed, trimmed). */
export function sameListView(
  a: ListViewState & { filters?: object },
  b: ListViewState & { filters?: object },
): boolean {
  return (
    a.term.trim() === b.term.trim() &&
    a.sortBy === b.sortBy &&
    a.sortDir === b.sortDir &&
    canonical(a.filters) === canonical(b.filters)
  );
}
