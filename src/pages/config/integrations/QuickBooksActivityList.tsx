import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiErrorMessage } from '@/api/tenantClient';
import { ErrorNote, Spinner } from '@/components/tenant/ui';
import {
  ACTIVITY_PAGE_SIZE,
  describeLogEntry,
  LOG_FETCH_LIMIT,
  pageCount,
  pageSlice,
  QUICKBOOKS_LOG_KEY,
  splitActivityLog,
} from '@/lib/quickbooksQuery';
import { quickbooksService } from '@/services/quickbooksService';
import type { QuickBooksLogEntry } from '@/types/quickbooks';
import { ActivityPager } from './ActivityPager';
import { QuickBooksNeedsAttention } from './QuickBooksNeedsAttention';

const timeFmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

const CARD =
  'flex h-full flex-col rounded-[10px] border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900';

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

function RecentActivity({ entries }: { entries: QuickBooksLogEntry[] }) {
  const [page, setPage] = useState(0);
  const at = Math.min(page, pageCount(entries.length, ACTIVITY_PAGE_SIZE) - 1);
  return (
    <section aria-label="QuickBooks recent activity" className={CARD}>
      <h2 className="text-sm font-semibold text-stone-950 dark:text-white">Recent activity</h2>
      <ul className="mt-1 divide-y divide-stone-100 dark:divide-stone-800">
        {pageSlice(entries, at).map((e) => (
          <RecentRow key={e.id} entry={e} />
        ))}
      </ul>
      <ActivityPager page={at} total={entries.length} onPage={setPage} label="activity" />
    </section>
  );
}

/**
 * What QuickBooks last did, so an admin can see why something failed. Failures and
 * skips that nothing has fixed yet are pulled into their own panel and folded
 * together, so a big sync (or one problem repeating on every run) cannot push them
 * out of view. Both panels page the same number of rows and sit side by side at
 * the same height on a wide screen.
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
    <div className={`grid items-stretch gap-6 ${attention.length > 0 ? 'xl:grid-cols-2' : ''}`}>
      {attention.length > 0 && <QuickBooksNeedsAttention items={attention} />}
      <RecentActivity entries={recent} />
    </div>
  );
}
