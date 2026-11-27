import { useState, useRef, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search, X, Loader2, Landmark } from 'lucide-react';
import { chartOfAccountsService } from '@/services/chartOfAccountsService';
import { useUserPermissions } from '@/hooks/useUserPermissions';
import { cn } from '@/lib/utils';
import { fieldCls } from '@/components/crm/formUtils';
import { PickerNotFound } from '@/components/PickerNotFound';
import { accountPickerFilters } from '@/lib/accountPickerFilters';
import {
  CHART_OF_ACCOUNTS_PATH, EXISTING_MATCH_LIMIT, accountUnavailableReason, findExistingMatch, newAccountHref,
} from '@/lib/pickerCreate';
import type { Account, AccountType } from '@/types/chartOfAccounts';

const RESULT_LIMIT = 8;

export interface AccountRef {
  id: string;
  code: string;
  name: string;
}

export interface AccountPickerOptions {
  required?: boolean;
  placeholder?: string;
  ariaLabel?: string;
  /** Restricts results to these account types (e.g. Journal Entry's From/To
   *  accounts require ['bank', 'cash'] — cashtransfer AD-7). The plain GET
   *  /accounts endpoint has no `type` query param, so this switches to
   *  POST /accounts/search with a `type in [...]` filter instead of
   *  listAccounts, still ANDed with postable=true&active=true. */
  types?: AccountType[];
  /** Restricts results to these chart-of-accounts categories by code (e.g. 4000
   *  Revenue). Like `types`, it switches to POST /accounts/search. */
  categoryCodes?: number[];
}

// Shared account picker — the highest-leverage piece of this module. Every
// screen that posts to a chart-of-accounts account (Default Accounts,
// Journal Entry's From/To accounts) uses this rather than its own query, so
// the one rule that matters is enforced in one place: always
// postable=true&active=true, the exact filter that keeps header ("super")
// accounts and inactive accounts out of every transaction dropdown. Mirrors
// VendorPicker's debounced search-as-you-type UX. Cosmetic/behavioral knobs
// live under `options` (not their own top-level props) to stay within the
// 5-prop cap.
//
// A code/name that isn't in the list offers "Create it" — in a new tab, because
// the Chart of Accounts create form is a drawer on its own page and these
// pickers sit on forms whose unsaved state isn't stashed. Before offering it, an
// unfiltered lookup rules out an account that already exists but is inactive,
// hidden, a header (non-postable), or of a type this field excludes, so nothing
// the user types can lead to a duplicate. The lists refetch when the tab
// regains focus, so the new account is there on return.
export function AccountPicker({
  value,
  onChange,
  options,
}: {
  value: AccountRef | null;
  onChange: (account: AccountRef | null) => void;
  options?: AccountPickerOptions;
}) {
  const {
    required,
    placeholder = 'Click to browse, or search by code/name…',
    ariaLabel = 'Search account',
    types,
    categoryCodes,
  } = options ?? {};
  const [term, setTerm] = useState('');
  const [debounced, setDebounced] = useState('');
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const { hasPermission } = useUserPermissions();
  const canCreate = hasPermission('chart_of_account', 'create');

  useEffect(() => {
    const t = setTimeout(() => setDebounced(term.trim()), 300);
    return () => clearTimeout(t);
  }, [term]);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const typeFilters = accountPickerFilters(types, categoryCodes);

  const { data: results = [], isFetching } = useQuery({
    queryKey: ['account-picker', debounced, types, categoryCodes],
    enabled: open,
    staleTime: 30 * 1000,
    refetchOnWindowFocus: 'always',
    queryFn: async (): Promise<AccountRef[]> => {
      const page = typeFilters
        ? await chartOfAccountsService.searchAccounts(
          { filters: typeFilters, search: debounced || undefined, limit: RESULT_LIMIT },
          { postable: true, active: true },
        )
        : await chartOfAccountsService.listAccounts({
          postable: true,
          active: true,
          search: debounced || undefined,
          limit: RESULT_LIMIT,
        });
      return page.records.map((a) => ({ id: a.id, code: a.code, name: a.name }));
    },
  });

  // Runs only once the (postable/active/type-narrowed) list has no exact code or
  // name match, and deliberately without those narrowings, so an inactive,
  // hidden, header or wrong-type account of that code/name is still found.
  const exactInResults = findExistingMatch(results, debounced, (a) => [a.code, a.name]) !== null;
  const { data: existingAccount = null, isFetching: isChecking } = useQuery({
    queryKey: ['account-picker-existing', debounced],
    enabled: open && debounced.length > 0 && !isFetching && !exactInResults,
    staleTime: 30 * 1000,
    refetchOnWindowFocus: 'always',
    queryFn: async (): Promise<Account | null> => {
      const page = await chartOfAccountsService.listAccounts({ search: debounced, limit: EXISTING_MATCH_LIMIT });
      return findExistingMatch(page.records, debounced, (a) => [a.code, a.name]);
    },
  });
  const showNotFound = open && debounced.length > 0 && !isFetching && !isChecking && !exactInResults;

  function select(account: AccountRef) {
    onChange(account);
    setOpen(false);
    setTerm('');
    setDebounced('');
  }

  if (value) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm">
        <Landmark className="size-3.5 shrink-0 text-stone-400" aria-hidden="true" />
        <span className="font-mono text-2xs text-stone-500 shrink-0">{value.code}</span>
        <span className="flex-1 truncate font-medium text-stone-800">{value.name}</span>
        <button
          type="button"
          onClick={() => onChange(null)}
          aria-label="Change account"
          className="shrink-0 rounded p-0.5 text-stone-500 hover:bg-stone-100 hover:text-stone-600 transition-colors"
        >
          <X className="size-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-stone-400" />
        <input
          type="text"
          required={required}
          value={term}
          onChange={(e) => { setTerm(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          placeholder={placeholder}
          className={cn(fieldCls, 'pl-8')}
          aria-label={ariaLabel}
        />
        {isFetching && (
          <Loader2 className="absolute right-2.5 top-1/2 -translate-y-1/2 size-3.5 animate-spin text-stone-400" />
        )}
      </div>

      {open && (
        <div className="absolute z-20 mt-1 w-full rounded-lg border border-stone-200 bg-white py-1 shadow-lg max-h-64 overflow-y-auto modal-scrollbar">
          {results.length === 0 && !isFetching && (
            <p className="px-3 py-2 text-xs text-stone-500">
              {debounced ? 'No matching accounts.' : 'No postable accounts available.'}
            </p>
          )}
          {results.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => select(a)}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-stone-700 hover:bg-accent/10 transition-colors"
            >
              <span className="font-mono text-2xs text-stone-500 shrink-0">{a.code}</span>
              <span className="truncate">{a.name}</span>
            </button>
          ))}
          {showNotFound && (
            <PickerNotFound
              entity="account"
              term={debounced}
              existing={existingAccount
                ? {
                  name: `${existingAccount.code} ${existingAccount.name}`,
                  statusLabel: accountUnavailableReason(existingAccount),
                  href: `${CHART_OF_ACCOUNTS_PATH}/${existingAccount.id}`,
                }
                : null}
              createHref={canCreate ? newAccountHref(debounced, types?.[0]) : undefined}
            />
          )}
        </div>
      )}
    </div>
  );
}
