import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { apiErrorMessage } from '@/api/tenantClient';
import { useUserPermissions } from '@/hooks/useUserPermissions';
import {
  ACTIVITY_PAGE_SIZE,
  attentionCountsByEntity,
  describeLogEntry,
  entityLabel,
  pageCount,
  pageSlice,
  QUICKBOOKS_LOG_KEY,
  type AttentionItem,
} from '@/lib/quickbooksQuery';
import { quickbooksService } from '@/services/quickbooksService';
import { ActivityPager } from './ActivityPager';

const timeFmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const ALL = 'all';
const ACTIVITY_CARD =
  'flex h-full flex-col rounded-[10px] border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900';

/** One problem: what went wrong first (it wraps, never overflows), then what, how often and when. */
function AttentionRow({ item }: { item: AttentionItem }) {
  const { entry, count } = item;
  return (
    <li className="py-2.5">
      <p className="break-words text-xs font-medium text-red-700 dark:text-red-400">{entry.message || 'Failed'}</p>
      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-stone-500">
        <span>{describeLogEntry(entry)}</span>
        {count > 1 && <span>· repeated {count} times</span>}
        <time dateTime={entry.createdAt}>· {timeFmt.format(new Date(entry.createdAt))}</time>
      </p>
    </li>
  );
}

/** "Clear all", asked twice so a misclick cannot hide a real problem. */
function ClearAll({ count }: { count: number }) {
  const qc = useQueryClient();
  const [asking, setAsking] = useState(false);
  const clear = useMutation({
    mutationFn: quickbooksService.clearAttention,
    onSuccess: () => {
      setAsking(false);
      toast.success('Cleared. A problem that happens again will show up again.');
      void qc.invalidateQueries({ queryKey: QUICKBOOKS_LOG_KEY });
    },
    onError: (e) => toast.error(apiErrorMessage(e, 'Could not clear the list.')),
  });

  if (!asking) {
    return (
      <button
        type="button"
        onClick={() => setAsking(true)}
        aria-label={`Clear all ${count} problems`}
        className="shrink-0 text-xs font-semibold text-stone-600 hover:underline dark:text-stone-300"
      >
        Clear all
      </button>
    );
  }
  return (
    <div role="group" aria-label="Confirm clearing all problems" className="flex shrink-0 items-center gap-2">
      <button
        type="button"
        onClick={() => clear.mutate()}
        disabled={clear.isPending}
        aria-label={`Confirm: clear ${count} problems`}
        className="rounded-md bg-stone-900 px-2.5 py-1 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
      >
        {clear.isPending ? 'Clearing…' : `Clear ${count}`}
      </button>
      <button
        type="button"
        onClick={() => setAsking(false)}
        disabled={clear.isPending}
        aria-label="Keep the problems"
        className="text-xs font-medium text-stone-500 hover:underline"
      >
        Cancel
      </button>
    </div>
  );
}

/**
 * Failures and skips nothing has fixed yet, a page at a time, filterable by what they
 * belong to. Clearing hides what is listed now (the log is untouched); a problem that
 * happens again is a new row and comes back by itself.
 */
export function QuickBooksNeedsAttention({ items }: { items: AttentionItem[] }) {
  const { hasPermission } = useUserPermissions();
  const canClear = hasPermission('integration', 'configure');
  const [picked, setFilter] = useState(ALL);
  const [page, setPage] = useState(0);
  const counts = useMemo(() => attentionCountsByEntity(items), [items]);
  // A refresh can clear the picked type's last problem; fall back to All rather than show nothing.
  const filter = counts.some((c) => c.entityType === picked) ? picked : ALL;
  const shown = filter === ALL ? items : items.filter((i) => i.entry.entityType === filter);
  // A refresh can also shorten the list under the current page.
  const at = Math.min(page, pageCount(shown.length, ACTIVITY_PAGE_SIZE) - 1);

  const chip = (value: string, label: string, n: number) => (
    <button
      key={value}
      type="button"
      onClick={() => {
        setFilter(value);
        setPage(0);
      }}
      aria-pressed={filter === value}
      aria-label={`Show ${label.toLowerCase()} problems (${n})`}
      className={`rounded-full border px-2.5 py-1 text-xs font-medium ${
        filter === value
          ? 'border-red-300 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300'
          : 'border-stone-200 text-stone-600 hover:bg-stone-50 dark:border-stone-700 dark:text-stone-300 dark:hover:bg-stone-800'
      }`}
    >
      {label} · {n}
    </button>
  );

  return (
    <section aria-label="QuickBooks items needing attention" className={ACTIVITY_CARD}>
      <div className="flex items-start justify-between gap-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-red-700 dark:text-red-400">
          <AlertTriangle className="size-4" aria-hidden="true" />
          Needs attention
          <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs text-red-700 dark:bg-red-950/50 dark:text-red-300">
            {items.length}
          </span>
        </h2>
        {canClear && <ClearAll count={items.length} />}
      </div>
      <p className="mt-1 text-xs text-stone-500">
        Failed or skipped items that nothing has fixed yet. A problem that repeats on every sync is listed once.
      </p>
      {counts.length > 1 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {chip(ALL, 'All', items.length)}
          {counts.map((c) => chip(c.entityType, entityLabel(c.entityType), c.count))}
        </div>
      )}
      <ul className="mt-2 divide-y divide-stone-100 dark:divide-stone-800">
        {pageSlice(shown, at).map((item) => (
          <AttentionRow key={item.entry.id} item={item} />
        ))}
      </ul>
      <ActivityPager page={at} total={shown.length} onPage={setPage} label="problems" />
    </section>
  );
}
