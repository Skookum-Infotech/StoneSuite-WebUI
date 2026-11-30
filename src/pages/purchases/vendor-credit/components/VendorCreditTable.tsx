import { useState, useEffect, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Search, X, FilePlus, Pencil, Filter, ChevronLeft, ChevronRight, Download, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { apiErrorMessage } from '@/api/tenantClient';
import { vendorCreditService } from '@/services/vendorCreditService';
import { lookupService } from '@/services/lookupService';
import { useUserPermissions } from '@/hooks/useUserPermissions';
import { VC_EDITABLE_STATUSES, VC_STATUS_COLORS } from '@/lib/vendorCreditForm';
import { exportPagedCsv, fmtCsvDate } from '@/lib/csvExport';
import {
  EMPTY_FILTER_STATE, hasActiveFilters, toFilterClauses, type VendorCreditFilterState,
} from '@/lib/vendorCreditFilters';
import { VendorCreditFilterDrawer } from './VendorCreditFilterDrawer';
import { VendorCreditStatusControl } from './VendorCreditStatusControl';
import { ReadOnlyStatusPill } from '@/pages/sales/components/ReadOnlyStatusPill';
import type { VendorCreditSearchRequest } from '@/types/vendorCredit';
import { formatDateValue, LIST_DATE_OPTIONS } from '@/lib/dateUtils';
import { VendorLink } from '@/pages/purchases/vendor/components/VendorLink';
import { SortIcon } from '@/components/ui/SortIcon';
import { useListUrlState } from '@/hooks/useListUrlState';
import { SavedViewsMenu } from '@/components/tenant/SavedViewsMenu';
import { filteredListViews, type ViewOf } from '@/lib/listViews';

// Columns still shown below the sm breakpoint (indexes into the header row); the rest return from sm up.
const PHONE_COLUMNS = new Set([0, 1, 2, 6]);

const EXPORT_PAGE_SIZE = 200;
const PAGE_SIZE = 25;

// Vendor Credits are a dedicated relational module, not a generic CRM/JSONB
// workflow record, so — like Vendor Bill/Vendor Payment — this table talks to
// vendorCreditService (/api/tenant/vendor-credits*) directly rather than
// reusing CrmRecordTable/crmService. Mirrors VendorPaymentTable's search/sort/
// cursor-pagination UX, minus the Approval column (Vendor Credit has no
// multi-approver quorum — approval is a plain status move, backend AD-2).
//
// Sort buttons deliberately skip `status`/`vendor_id` even though the backend
// allows sorting on them: both are internal integer ids, so their order means
// nothing to a reader (mirrors VendorPaymentTable).

type SortField = 'creditDate' | 'grandTotal' | 'unappliedAmount' | 'recordNumber';

const SORT_LABELS: Record<SortField, string> = {
  creditDate: 'Credit Date',
  grandTotal: 'Amount',
  unappliedAmount: 'Unapplied',
  recordNumber: 'Credit #',
};

const SORT_FIELDS = Object.keys(SORT_LABELS) as SortField[];

const SORT_KEY: Record<SortField, string> = {
  creditDate: 'credit_date',
  grandTotal: 'grand_total',
  unappliedAmount: 'unapplied_amount',
  recordNumber: 'record_number',
};

function currency(n: number | undefined): string {
  return (n ?? 0).toLocaleString(undefined, { style: 'currency', currency: 'USD' });
}

function fmtDate(iso?: string | null): string {
  if (!iso) return '—';
  return formatDateValue(iso, undefined, LIST_DATE_OPTIONS);
}

const SAVED_VIEWS = filteredListViews('vendor-credits', SORT_FIELDS, EMPTY_FILTER_STATE);

export function VendorCreditTable() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const topRef = useRef<HTMLDivElement>(null);

  // Inline status change from the list row's status pill — mirrors the
  // Detail page's transition mutation (see VendorCreditDetailPage.tsx).
  const transition = useMutation({
    mutationFn: (vars: { id: string; toStatusCode: string }) => vendorCreditService.transition(vars.id, vars.toStatusCode),
    onSuccess: (updated) => {
      queryClient.setQueryData(['vendor-credit', updated.id], updated);
      queryClient.invalidateQueries({ queryKey: ['vendor-credits'] });
    },
  });

  const { hasPermission, isSuperAdmin, isLoading: permissionsLoading } = useUserPermissions();
  const canEdit = permissionsLoading || hasPermission('vendor_credit', 'update');

  const { search: debounced, sortBy, sortDir, setSearch: setDebounced, setSort } = useListUrlState<SortField>({
    sortFields: SORT_FIELDS,
    defaultSort: { field: 'recordNumber', dir: 'desc' },
  });
  const [term, setTerm] = useState(debounced);
  const [filters, setFilters] = useState<VendorCreditFilterState>(EMPTY_FILTER_STATE);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [cursor, setCursor] = useState('');
  const [prevCursors, setPrevCursors] = useState<string[]>([]);

  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const { data: lookups } = useQuery({
    queryKey: ['crm-lookups'],
    queryFn: lookupService.getCrmLookups,
    staleTime: 10 * 60 * 1000,
  });
  const employeeNames = new Map((lookups?.employees ?? []).map((e) => [String(e.id), e.name]));

  useEffect(() => {
    const t = setTimeout(() => {
      setDebounced(term.trim());
      setCursor('');
      setPrevCursors([]);
    }, 300);
    return () => clearTimeout(t);
  }, [term, setDebounced]);

  const req: VendorCreditSearchRequest = {
    search: debounced || undefined,
    filters: toFilterClauses(filters),
    sort: [{ field: SORT_KEY[sortBy], dir: sortDir }],
    limit: PAGE_SIZE,
    cursor: cursor || undefined,
  };

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['vendor-credits', req],
    queryFn: () => vendorCreditService.searchVendorCredits(req),
    placeholderData: (prev) => prev,
  });

  const records = data?.records ?? [];
  const hasMore = data?.hasMore ?? false;
  const hasPrev = prevCursors.length > 0;
  const pageNum = prevCursors.length + 1;

  function scrollToTop() {
    topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function goNext() {
    if (!data?.nextCursor) return;
    setPrevCursors((p) => [...p, cursor]);
    setCursor(data.nextCursor);
    scrollToTop();
  }

  function goPrev() {
    const prev = prevCursors[prevCursors.length - 1] ?? '';
    setPrevCursors((p) => p.slice(0, -1));
    setCursor(prev);
    scrollToTop();
  }

  const filtersActive = hasActiveFilters(filters);
  const hasFilters = Boolean(term) || filtersActive;

  function clearFilters() {
    setTerm('');
    setFilters(EMPTY_FILTER_STATE);
    setCursor('');
    setPrevCursors([]);
  }

  function applyFilters(next: VendorCreditFilterState) {
    setFilters(next);
    setCursor('');
    setPrevCursors([]);
  }

  // A saved view is the same as setting the search, sort and filters by hand.
  function applyView(view: ViewOf<typeof SAVED_VIEWS>) {
    setTerm(view.term);
    setSort(view.sortBy, view.sortDir);
    setFilters(view.filters);
    setCursor('');
    setPrevCursors([]);
  }

  function handleSort(field: SortField) {
    setSort(field, sortBy === field ? (sortDir === 'asc' ? 'desc' : 'asc') : 'desc');
    setCursor('');
    setPrevCursors([]);
  }

  async function handleDownloadCsv() {
    setIsExporting(true);
    setExportError(null);
    try {
      await exportPagedCsv(
        (exportCursor) => vendorCreditService.searchVendorCredits({ ...req, limit: EXPORT_PAGE_SIZE, cursor: exportCursor }),
        ['Credit #', 'Vendor', 'Status', 'Reference #', 'Reason', 'Credit Date', 'Owner', 'Amount', 'Applied', 'Unapplied'],
        (credit) => [
          credit.vendorCreditNumber ?? '',
          credit.vendor?.name ?? '',
          credit.status ?? '',
          credit.referenceNumber ?? '',
          credit.reason ?? '',
          fmtCsvDate(credit.creditDate),
          (credit.ownerEmployeeId ? employeeNames.get(String(credit.ownerEmployeeId)) : undefined) ?? '',
          String(credit.grandTotal ?? 0),
          String(credit.appliedTotal ?? 0),
          String(credit.unappliedAmount ?? 0),
        ],
        'Vendor Credit',
      );
    } catch (err) {
      setExportError(apiErrorMessage(err));
    } finally {
      setIsExporting(false);
    }
  }

  return (
    <div ref={topRef} className="flex flex-col gap-3 scroll-mt-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-stone-400" />
          <input
            type="text"
            placeholder="Search credit #, vendor, reference…"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            aria-label="Search vendor credits"
            className="h-8 w-full rounded-lg border border-stone-200 bg-white pl-8 pr-3 text-xs text-stone-900 placeholder:text-stone-500 focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand transition-all duration-150"
          />
        </div>

        <button
          onClick={() => setFiltersOpen(true)}
          aria-label="Open filters"
          className={cn(
            'flex items-center gap-1.5 h-8 px-3 rounded-lg border text-xs font-medium transition-colors',
            filtersActive
              ? 'border-brand/40 bg-accent text-accent-foreground'
              : 'border-stone-200 bg-white text-stone-500 hover:bg-stone-50',
          )}
        >
          <Filter className="size-3.5" />
          Filters
        </button>

        <div className="h-5 w-px bg-stone-200" aria-hidden="true" />

        <div className="flex items-center gap-1.5">
          <span className="text-2xs font-semibold uppercase tracking-wider text-stone-500 pr-0.5">Sort:</span>
          {(Object.entries(SORT_LABELS) as [SortField, string][]).map(([field, label]) => (
            <button
              key={field}
              onClick={() => handleSort(field)}
              aria-label={`Sort by ${label}`}
              className={cn(
                'flex items-center gap-1.5 rounded-md px-2.5 py-1 text-2xs font-semibold transition-colors',
                sortBy === field
                  ? 'bg-accent text-accent-foreground ring-1 ring-accent-foreground/20'
                  : 'bg-white border border-stone-200 text-stone-500 hover:border-stone-300 hover:text-stone-700',
              )}
            >
              {label}
              <SortIcon active={sortBy === field} dir={sortDir} />
            </button>
          ))}
        </div>

        <SavedViewsMenu
          config={SAVED_VIEWS}
          current={{ term, sortBy, sortDir, filters }}
          onApply={applyView}
        />

        {hasFilters && (
          <button
            onClick={clearFilters}
            aria-label="Clear search and filters"
            className="flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 h-8 text-xs text-stone-500 hover:bg-stone-50 transition-colors"
          >
            <X className="size-3" />
            Clear
          </button>
        )}

        {records.length > 0 && (
          <button
            type="button"
            onClick={handleDownloadCsv}
            disabled={isExporting}
            aria-label={hasFilters ? 'Download filtered vendor credits as CSV' : 'Download all vendor credits as CSV'}
            className="ml-auto flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 h-8 text-xs font-medium text-stone-600 hover:bg-stone-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {isExporting ? <Loader2 className="size-3.5 animate-spin" /> : <Download className="size-3.5" />}
            {isExporting ? 'Exporting…' : hasFilters ? 'Download filtered CSV' : 'Download CSV'}
          </button>
        )}
      </div>

      {isError && (
        <p role="alert" className="text-xs text-red-500">
          {apiErrorMessage(error, 'Failed to load vendor credits. Please try again.')}
        </p>
      )}
      {exportError && (
        <p role="alert" className="text-xs text-red-500">Failed to export CSV: {exportError}</p>
      )}

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
        <div className="overflow-x-auto modal-scrollbar">
          <table className="w-full sm:min-w-[980px] text-left text-xs">
            <thead className="border-b border-stone-200 bg-table-header">
              <tr>
                <th className="px-4 max-sm:px-2 py-3 text-xs font-semibold uppercase tracking-wider text-stone-500">Credit #</th>
                <th className="px-4 max-sm:px-2 py-3 text-xs font-semibold uppercase tracking-wider text-stone-500">Vendor</th>
                <th className="px-4 max-sm:px-2 py-3 text-xs font-semibold uppercase tracking-wider text-stone-500">Status</th>
                <th className="px-4 max-sm:px-2 py-3 text-xs font-semibold uppercase tracking-wider text-stone-500 max-sm:hidden">Reason</th>
                <th className="px-4 max-sm:px-2 py-3 text-xs font-semibold uppercase tracking-wider text-stone-500 max-sm:hidden">Credit Date</th>
                <th className="px-4 max-sm:px-2 py-3 text-xs font-semibold uppercase tracking-wider text-stone-500 max-sm:hidden">Owner</th>
                <th className="px-4 max-sm:px-2 py-3 text-xs font-semibold uppercase tracking-wider text-stone-500 text-right">Amount</th>
                <th className="px-4 max-sm:px-2 py-3 text-xs font-semibold uppercase tracking-wider text-stone-500 text-right max-sm:hidden">Unapplied</th>
                {canEdit && (
                  <th className="px-4 max-sm:px-2 py-3 text-xs font-semibold uppercase tracking-wider text-stone-500 text-right max-sm:hidden">Actions</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {isLoading ? (
                Array.from({ length: 5 }, (_, i) => (
                  <tr key={i}>
                    {Array.from({ length: canEdit ? 9 : 8 }, (_, j) => (
                      <td key={j} className={cn('px-4 max-sm:px-2 py-3', !PHONE_COLUMNS.has(j) && 'max-sm:hidden')}><div className="animate-pulse h-3 rounded bg-stone-100 w-16" /></td>
                    ))}
                  </tr>
                ))
              ) : records.length > 0 ? (
                records.map((credit) => {
                  const ownerName = credit.ownerEmployeeId ? employeeNames.get(String(credit.ownerEmployeeId)) : undefined;
                  return (
                    <tr key={credit.id} className="group hover:bg-accent/10 transition-colors duration-150">
                      <td className="px-4 max-sm:px-2 py-3.5">
                        <Link
                          to={`/purchases/vendor_credit/${credit.id}`}
                          className="font-mono text-xs font-semibold whitespace-nowrap text-stone-900 hover:text-accent-foreground transition-colors"
                        >
                          {credit.vendorCreditNumber || '—'}
                        </Link>
                      </td>
                      <td className="px-4 max-sm:px-2 py-3.5 text-xs text-stone-700 truncate max-w-[200px]">
                        <VendorLink vendor={credit.vendor} />
                      </td>
                      <td className="px-4 max-sm:px-2 py-3.5">
                        {isSuperAdmin ? (
                          <VendorCreditStatusControl
                            order={{ statusCode: credit.statusCode }}
                            onChange={(code) => transition.mutate({ id: credit.id, toStatusCode: code })}
                            disabled={transition.isPending && transition.variables?.id === credit.id}
                            variant="pill"
                          />
                        ) : (
                          <ReadOnlyStatusPill label={credit.status} color={VC_STATUS_COLORS[credit.statusCode]} />
                        )}
                      </td>
                      <td className="px-4 max-sm:px-2 py-3.5 text-xs text-stone-500 truncate max-w-[200px] max-sm:hidden">
                        {credit.reason || '—'}
                      </td>
                      <td className="px-4 max-sm:px-2 py-3.5 text-xs text-stone-500 tabular-nums whitespace-nowrap max-sm:hidden">
                        {fmtDate(credit.creditDate)}
                      </td>
                      <td className="px-4 max-sm:px-2 py-3.5 text-xs text-stone-500 truncate max-w-[140px] max-sm:hidden">
                        {ownerName ?? '—'}
                      </td>
                      <td className="px-4 max-sm:px-2 py-3.5 text-xs font-semibold text-stone-900 tabular-nums text-right whitespace-nowrap">
                        {currency(credit.grandTotal)}
                      </td>
                      <td className="px-4 max-sm:px-2 py-3.5 text-xs font-semibold text-stone-900 tabular-nums text-right whitespace-nowrap max-sm:hidden">
                        {currency(credit.unappliedAmount)}
                      </td>
                      {canEdit && (
                        <td className="px-4 max-sm:px-2 py-3.5 text-right max-sm:hidden">
                          {VC_EDITABLE_STATUSES.has(credit.statusCode) ? (
                            <button
                              type="button"
                              onClick={() => navigate(`/purchases/vendor_credit/${credit.id}/edit`)}
                              aria-label={`Edit vendor credit ${credit.vendorCreditNumber}`}
                              className="inline-flex items-center justify-center rounded-lg border border-stone-200 bg-white p-2 text-stone-500 transition-colors hover:bg-accent hover:border-accent hover:text-accent-foreground cursor-pointer"
                            >
                              <Pencil className="size-4" />
                            </button>
                          ) : (
                            <span className="text-2xs text-stone-500">—</span>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={8 + (canEdit ? 1 : 0)} className="py-16 text-center">
                    {!hasFilters ? (
                      <div className="flex flex-col items-center gap-3">
                        <div className="rounded-2xl bg-stone-100 p-4">
                          <FilePlus className="size-6 text-stone-400" />
                        </div>
                        <p className="text-sm font-semibold text-stone-700">No vendor credits recorded yet.</p>
                        <p className="text-xs text-stone-500">Record your first vendor credit to get started.</p>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-3">
                        <div className="rounded-2xl bg-stone-100 p-4">
                          <Search className="size-6 text-stone-400" />
                        </div>
                        <p className="text-sm font-semibold text-stone-700">No vendor credits match the current search.</p>
                        <p className="text-xs text-stone-500">Try adjusting your search or filters.</p>
                      </div>
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {records.length > 0 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-stone-100 bg-stone-50/40">
            <p className="text-xs text-stone-500 tabular-nums">
              Page {pageNum}{hasMore ? '' : ' · last page'}
            </p>
            <div className="flex items-center gap-1.5">
              <button
                onClick={goPrev}
                disabled={!hasPrev}
                className="flex items-center gap-1.5 h-8 px-3 rounded-lg border border-stone-200 bg-white text-xs font-medium text-stone-600 hover:bg-stone-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                aria-label="Previous page"
              >
                <ChevronLeft className="size-3.5" />
                Previous
              </button>
              <button
                onClick={goNext}
                disabled={!hasMore}
                className="flex items-center gap-1.5 h-8 px-3 rounded-lg border border-stone-200 bg-white text-xs font-medium text-stone-600 hover:bg-stone-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                aria-label="Next page"
              >
                Next
                <ChevronRight className="size-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {filtersOpen && (
        <VendorCreditFilterDrawer
          onClose={() => setFiltersOpen(false)}
          value={filters}
          onApply={applyFilters}
        />
      )}
    </div>
  );
}
