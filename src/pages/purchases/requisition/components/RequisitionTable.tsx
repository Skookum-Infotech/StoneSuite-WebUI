import { useState, useEffect, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Search, X, Inbox, Pencil, Filter, ChevronLeft, ChevronRight, ShieldCheck, Download, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { apiErrorMessage } from '@/api/tenantClient';
import { requisitionService } from '@/services/requisitionService';
import { lookupService } from '@/services/lookupService';
import { useUserPermissions } from '@/hooks/useUserPermissions';
import { PRIORITY_COLORS, REQUISITION_STATUS_COLORS, priorityLabel } from '@/lib/requisitionForm';
import { exportPagedCsv, fmtCsvDate } from '@/lib/csvExport';
import {
  EMPTY_FILTER_STATE, hasActiveFilters, toFilterClauses, type RequisitionFilterState,
} from '@/lib/requisitionFilters';
import { RequisitionFilterDrawer } from './RequisitionFilterDrawer';
import { RequisitionStatusControl } from './RequisitionStatusControl';
import { ReadOnlyStatusPill } from '@/pages/sales/components/ReadOnlyStatusPill';
import type { RequisitionSearchRequest } from '@/types/requisition';
import { formatDateValue, LIST_DATE_OPTIONS } from '@/lib/dateUtils';
import { VendorLink } from '@/pages/purchases/vendor/components/VendorLink';
import { SortIcon } from '@/components/ui/SortIcon';
import { useListUrlState } from '@/hooks/useListUrlState';
import { SavedViewsMenu } from '@/components/tenant/SavedViewsMenu';
import { filteredListViews, type ViewOf } from '@/lib/listViews';

// Columns still shown below the sm breakpoint (indexes into the header row); the rest return from sm up.
const PHONE_COLUMNS = new Set([0, 1, 3, 8]);

const EXPORT_PAGE_SIZE = 200;
const PAGE_SIZE = 25;

// Requisitions are a dedicated relational module, not a generic CRM/JSONB
// workflow record, so — like Purchase Order/Estimate/Invoice — this table
// talks to requisitionService (/api/tenant/requisitions*) directly rather than
// reusing CrmRecordTable/crmService. Mirrors PurchaseOrderTable's search/sort/
// cursor-pagination UX.

// Only fields in requisition/resolver.go's `sortableFields` are offered.
// `needed_by_date` is deliberately absent: it's nullable, which breaks the
// keyset cursor's comparison, so the backend excludes it from the sort
// whitelist and a request for it would 400.
type SortField = 'recordNumber' | 'estimatedTotal' | 'priority' | 'status';

const SORT_LABELS: Record<SortField, string> = {
  recordNumber: 'Requisition #',
  estimatedTotal: 'Amount',
  priority: 'Priority',
  status: 'Status',
};

const SORT_FIELDS = Object.keys(SORT_LABELS) as SortField[];

const SORT_KEY: Record<SortField, string> = {
  recordNumber: 'record_number',
  estimatedTotal: 'estimated_total',
  priority: 'priority',
  status: 'status',
};

const APPROVAL_LABELS: Record<string, string> = {
  pending: 'Pending Approval',
  approved: 'Approved',
};
const APPROVAL_COLORS: Record<string, string> = {
  pending: '#f59e0b',
  approved: '#22c55e',
};

function currency(n: number | undefined): string {
  return (n ?? 0).toLocaleString(undefined, { style: 'currency', currency: 'USD' });
}

function fmtDate(iso?: string): string {
  if (!iso) return '—';
  return formatDateValue(iso, undefined, LIST_DATE_OPTIONS);
}

const SAVED_VIEWS = filteredListViews('requisitions', SORT_FIELDS, EMPTY_FILTER_STATE);

export function RequisitionTable() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const topRef = useRef<HTMLDivElement>(null);

  // Inline status change from the list row's status pill — mirrors the
  // Detail page's transition mutation (see RequisitionDetailPage.tsx).
  const transition = useMutation({
    mutationFn: (vars: { id: string; toStatusCode: string }) => requisitionService.transition(vars.id, vars.toStatusCode),
    onSuccess: (updated) => {
      queryClient.setQueryData(['requisition', updated.id], updated);
      queryClient.invalidateQueries({ queryKey: ['requisitions'] });
    },
  });

  const { hasPermission, isSuperAdmin, isLoading: permissionsLoading } = useUserPermissions();
  const canEdit = permissionsLoading || hasPermission('requisition', 'update');

  const { search: debounced, sortBy, sortDir, setSearch: setDebounced, setSort } = useListUrlState<SortField>({
    sortFields: SORT_FIELDS,
    defaultSort: { field: 'recordNumber', dir: 'desc' },
  });
  const [term, setTerm] = useState(debounced);
  const [filters, setFilters] = useState<RequisitionFilterState>(EMPTY_FILTER_STATE);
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

  const req: RequisitionSearchRequest = {
    search: debounced || undefined,
    filters: toFilterClauses(filters),
    sort: [{ field: SORT_KEY[sortBy], dir: sortDir }],
    limit: PAGE_SIZE,
    cursor: cursor || undefined,
  };

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['requisitions', req],
    queryFn: () => requisitionService.searchRequisitions(req),
    placeholderData: (prev) => prev,
  });

  const records = data?.records ?? [];
  const hasMore = data?.hasMore ?? false;
  const hasPrev = prevCursors.length > 0;
  const pageNum = prevCursors.length + 1;

  function scrollToTop() {
    topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // Cursors are opaque — only ever pass back what the server returned.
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

  function applyFilters(next: RequisitionFilterState) {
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
        (exportCursor) => requisitionService.searchRequisitions({ ...req, limit: EXPORT_PAGE_SIZE, cursor: exportCursor }),
        ['Requisition #', 'Requested By', 'Department', 'Status', 'Approval', 'Priority', 'Needed By', 'Suggested Vendor', 'Estimated Total'],
        (reqn) => [
          reqn.requisitionNumber ?? '',
          (reqn.requestedByEmployeeId ? employeeNames.get(String(reqn.requestedByEmployeeId)) : undefined) ?? '',
          reqn.department ?? '',
          reqn.status ?? '',
          APPROVAL_LABELS[reqn.approvalStatus] ?? '',
          priorityLabel(reqn.priority ?? ''),
          fmtCsvDate(reqn.neededByDate),
          reqn.vendor?.name ?? '',
          String(reqn.estimatedTotal ?? 0),
        ],
        'Requisition',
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
            placeholder="Search requisition #, vendor, item…"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            aria-label="Search requisitions"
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
            aria-label={hasFilters ? 'Download filtered requisitions as CSV' : 'Download all requisitions as CSV'}
            className="ml-auto flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 h-8 text-xs font-medium text-stone-600 hover:bg-stone-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {isExporting ? <Loader2 className="size-3.5 animate-spin" /> : <Download className="size-3.5" />}
            {isExporting ? 'Exporting…' : hasFilters ? 'Download filtered CSV' : 'Download CSV'}
          </button>
        )}
      </div>

      {/* A 400 here is an invalid filter key, not a generic failure —
          apiErrorMessage surfaces the server's InvalidFilterError text. */}
      {isError && (
        <p className="text-xs text-red-500">{apiErrorMessage(error, 'Failed to load requisitions. Please try again.')}</p>
      )}
      {exportError && (
        <p className="text-xs text-red-500">Failed to export CSV: {exportError}</p>
      )}

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
        <div className="overflow-x-auto modal-scrollbar">
          <table className="w-full sm:min-w-[980px] text-left text-xs">
            <thead className="border-b border-stone-200 bg-table-header">
              <tr>
                <th className="px-4 max-sm:px-2 py-3 text-xs font-semibold uppercase tracking-wider text-stone-500">Requisition #</th>
                <th className="px-4 max-sm:px-2 py-3 text-xs font-semibold uppercase tracking-wider text-stone-500">Requested By</th>
                <th className="px-4 max-sm:px-2 py-3 text-xs font-semibold uppercase tracking-wider text-stone-500 max-sm:hidden">Department</th>
                <th className="px-4 max-sm:px-2 py-3 text-xs font-semibold uppercase tracking-wider text-stone-500">Status</th>
                <th className="px-4 max-sm:px-2 py-3 text-xs font-semibold uppercase tracking-wider text-stone-500 max-sm:hidden">Approval</th>
                <th className="px-4 max-sm:px-2 py-3 text-xs font-semibold uppercase tracking-wider text-stone-500 max-sm:hidden">Priority</th>
                <th className="px-4 max-sm:px-2 py-3 text-xs font-semibold uppercase tracking-wider text-stone-500 max-sm:hidden">Needed By</th>
                <th className="px-4 max-sm:px-2 py-3 text-xs font-semibold uppercase tracking-wider text-stone-500 max-sm:hidden">Suggested Vendor</th>
                <th className="px-4 max-sm:px-2 py-3 text-xs font-semibold uppercase tracking-wider text-stone-500 text-right">Est. Total</th>
                {canEdit && (
                  <th className="px-4 max-sm:px-2 py-3 text-xs font-semibold uppercase tracking-wider text-stone-500 text-right max-sm:hidden">Actions</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {isLoading ? (
                Array.from({ length: 5 }, (_, i) => (
                  <tr key={i}>
                    {Array.from({ length: canEdit ? 10 : 9 }, (_, j) => (
                      <td key={j} className={cn('px-4 max-sm:px-2 py-3', !PHONE_COLUMNS.has(j) && 'max-sm:hidden')}><div className="animate-pulse h-3 rounded bg-stone-100 w-16" /></td>
                    ))}
                  </tr>
                ))
              ) : records.length > 0 ? (
                records.map((reqn) => {
                  const approvalLabel = APPROVAL_LABELS[reqn.approvalStatus];
                  const requesterName = reqn.requestedByEmployeeId
                    ? employeeNames.get(String(reqn.requestedByEmployeeId))
                    : undefined;
                  const priorityColor = PRIORITY_COLORS[reqn.priority] ?? '#a8a29e';
                  return (
                    <tr key={reqn.id} className="group hover:bg-accent/10 transition-colors duration-150">
                      <td className="px-4 max-sm:px-2 py-3.5 whitespace-nowrap">
                        <Link
                          to={`/purchases/requisition/${reqn.id}`}
                          aria-label={`Open requisition ${reqn.requisitionNumber}`}
                          className="inline-flex items-center gap-1.5 whitespace-nowrap font-mono text-xs font-semibold text-stone-900 hover:text-accent-foreground transition-colors"
                        >
                          {reqn.requisitionNumber || '—'}
                        </Link>
                      </td>
                      <td className="px-4 max-sm:px-2 py-3.5 text-xs text-stone-700 truncate max-w-[140px]">
                        {requesterName ?? '—'}
                      </td>
                      <td className="px-4 max-sm:px-2 py-3.5 text-xs text-stone-500 truncate max-w-[120px] max-sm:hidden">
                        {reqn.department || '—'}
                      </td>
                      <td className="px-4 max-sm:px-2 py-3.5">
                        {isSuperAdmin ? (
                          <RequisitionStatusControl
                            order={{ statusCode: reqn.statusCode, approvalStatus: reqn.approvalStatus, nextStatusCodes: reqn.nextStatusCodes }}
                            onChange={(code) => transition.mutate({ id: reqn.id, toStatusCode: code })}
                            disabled={transition.isPending && transition.variables?.id === reqn.id}
                            variant="pill"
                          />
                        ) : (
                          <ReadOnlyStatusPill label={reqn.status} color={REQUISITION_STATUS_COLORS[reqn.statusCode]} />
                        )}
                      </td>
                      <td className="px-4 max-sm:px-2 py-3.5 max-sm:hidden">
                        {approvalLabel ? (
                          <span
                            className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-2xs font-semibold whitespace-nowrap"
                            style={{ backgroundColor: `${APPROVAL_COLORS[reqn.approvalStatus]}18`, color: APPROVAL_COLORS[reqn.approvalStatus] }}
                          >
                            <ShieldCheck className="size-2.5" aria-hidden="true" />
                            {approvalLabel}
                          </span>
                        ) : (
                          <span className="text-2xs text-stone-500">—</span>
                        )}
                      </td>
                      <td className="px-4 max-sm:px-2 py-3.5 max-sm:hidden">
                        <span
                          className="inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-2xs font-semibold whitespace-nowrap"
                          style={{ backgroundColor: `${priorityColor}18`, color: priorityColor }}
                        >
                          {priorityLabel(reqn.priority)}
                        </span>
                      </td>
                      <td className="px-4 max-sm:px-2 py-3.5 text-xs text-stone-500 tabular-nums whitespace-nowrap max-sm:hidden">
                        {fmtDate(reqn.neededByDate)}
                      </td>
                      <td className="px-4 max-sm:px-2 py-3.5 text-xs text-stone-500 truncate max-w-[160px] max-sm:hidden">
                        <VendorLink vendor={reqn.vendor} />
                      </td>
                      <td className="px-4 max-sm:px-2 py-3.5 text-xs font-semibold text-stone-900 tabular-nums text-right whitespace-nowrap">
                        {currency(reqn.estimatedTotal)}
                      </td>
                      {canEdit && (
                        <td className="px-4 max-sm:px-2 py-3.5 text-right max-sm:hidden">
                          <button
                            type="button"
                            onClick={() => navigate(`/purchases/requisition/${reqn.id}/edit`)}
                            aria-label={`Edit requisition ${reqn.requisitionNumber}`}
                            className="inline-flex items-center justify-center rounded-lg border border-stone-200 bg-white p-2 text-stone-500 transition-colors hover:bg-accent hover:border-accent hover:text-accent-foreground cursor-pointer"
                          >
                            <Pencil className="size-4" />
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={9 + (canEdit ? 1 : 0)} className="py-16 text-center">
                    {!hasFilters ? (
                      <div className="flex flex-col items-center gap-3">
                        <div className="rounded-2xl bg-stone-100 p-4">
                          <Inbox className="size-6 text-stone-400" />
                        </div>
                        <p className="text-sm font-semibold text-stone-700">No requisitions raised yet.</p>
                        <p className="text-xs text-stone-500">Create your first requisition to get started.</p>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-3">
                        <div className="rounded-2xl bg-stone-100 p-4">
                          <Search className="size-6 text-stone-400" />
                        </div>
                        <p className="text-sm font-semibold text-stone-700">No requisitions match the current search.</p>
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
        <RequisitionFilterDrawer
          onClose={() => setFiltersOpen(false)}
          value={filters}
          onApply={applyFilters}
        />
      )}
    </div>
  );
}
