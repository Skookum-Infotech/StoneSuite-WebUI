import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle } from 'lucide-react';
import { apiErrorMessage } from '@/api/tenantClient';
import { ErrorNote, Spinner } from '@/components/tenant/ui';
import {
  ATTENTION_PREVIEW_COUNT,
  attentionCountsByEntity,
  describeLogEntry,
  entityLabel,
  LOG_FETCH_LIMIT,
  QUICKBOOKS_LOG_KEY,
  splitActivityLog,
  type AttentionItem,
} from '@/lib/quickbooksQuery';
import { quickbooksService } from '@/services/quickbooksService';
import type { QuickBooksLogEntry } from '@/types/quickbooks';

const timeFmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

const CARD = 'rounded-[10px] border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900';
const ALL = 'all';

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

function NeedsAttention({ items }: { items: AttentionItem[] }) {
  const [picked, setFilter] = useState(ALL);
  const [expanded, setExpanded] = useState(false);
  const counts = useMemo(() => attentionCountsByEntity(items), [items]);
  // A refresh can clear the picked type's last problem; fall back to All rather than show nothing.
  const filter = counts.some((c) => c.entityType === picked) ? picked : ALL;
  const shown = filter === ALL ? items : items.filter((i) => i.entry.entityType === filter);
  const visible = expanded ? shown : shown.slice(0, ATTENTION_PREVIEW_COUNT);

  const chip = (value: string, label: string, n: number) => (
    <button
      key={value}
      type="button"
      onClick={() => {
        setFilter(value);
        setExpanded(false);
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
    <section aria-label="QuickBooks items needing attention" className={CARD}>
      <h2 className="flex items-center gap-2 text-sm font-semibold text-red-700 dark:text-red-400">
        <AlertTriangle className="size-4" aria-hidden="true" />
        Needs attention
        <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs text-red-700 dark:bg-red-950/50 dark:text-red-300">
          {items.length}
        </span>
      </h2>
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
        {visible.map((item) => (
          <AttentionRow key={item.entry.id} item={item} />
        ))}
      </ul>
      {shown.length > ATTENTION_PREVIEW_COUNT && (
        <button
          type="button"
          onClick={() => setExpanded((e) => !e)}
          aria-expanded={expanded}
          className="mt-2 text-xs font-semibold text-stone-700 hover:underline dark:text-stone-200"
        >
          {expanded ? 'Show fewer' : `Show all ${shown.length}`}
        </button>
      )}
    </section>
  );
}

function RecentRow({ entry }: { entry: QuickBooksLogEntry }) {
  return (
    <li className="py-2.5">
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 text-xs font-semibold text-stone-900 dark:text-white">{describeLogEntry(entry)}</p>
        <time dateTime={entry.createdAt} className="shrink-0 text-xs text-stone-400">
          {timeFmt.format(new Date(entry.createdAt))}
        </time>
      </div>
      {entry.message && (
        <p className={`mt-0.5 break-words text-xs ${entry.status === 'error' ? 'text-red-600' : 'text-stone-500'}`}>
          {entry.message}
        </p>
      )}
    </li>
  );
}

/**
 * What QuickBooks last did, so an admin can see why something failed. Failures and
 * skips that nothing has fixed yet are pulled into their own panel and folded
 * together, so a big sync (or one problem repeating on every run) cannot push them
 * out of view. On a wide screen the two panels sit side by side.
 */
export function QuickBooksActivityList() {
  const logQ = useQuery({
    queryKey: QUICKBOOKS_LOG_KEY,
    queryFn: () => quickbooksService.syncLog(LOG_FETCH_LIMIT),
  });
  const { attention, recent } = useMemo(() => splitActivityLog(logQ.data ?? []), [logQ.data]);

  if (logQ.isLoading) {
    return (
      <section aria-label="QuickBooks recent activity" className={CARD}>
        <Spinner label="Loading activity…" />
      </section>
    );
  }
  if (logQ.error) {
    return (
      <section aria-label="QuickBooks recent activity" className={CARD}>
        <ErrorNote>{apiErrorMessage(logQ.error, 'Failed to load QuickBooks activity.')}</ErrorNote>
      </section>
    );
  }
  if (!logQ.data?.length) {
    return (
      <section aria-label="QuickBooks recent activity" className={CARD}>
        <h2 className="mb-3 text-sm font-semibold text-stone-950 dark:text-white">Recent activity</h2>
        <p className="text-xs text-stone-500">Nothing yet. Use Check connection to run a first call.</p>
      </section>
    );
  }

  return (
    <div className={`grid items-start gap-6 ${attention.length > 0 ? 'xl:grid-cols-2' : ''}`}>
      {attention.length > 0 && <NeedsAttention items={attention} />}
      <section aria-label="QuickBooks recent activity" className={CARD}>
        <h2 className="text-sm font-semibold text-stone-950 dark:text-white">Recent activity</h2>
        <ul className="mt-1 divide-y divide-stone-100 dark:divide-stone-800">
          {recent.map((e) => (
            <RecentRow key={e.id} entry={e} />
          ))}
        </ul>
      </section>
    </div>
  );
}
