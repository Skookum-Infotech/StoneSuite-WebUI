import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiErrorMessage } from '@/api/tenantClient';
import { ErrorNote, Spinner } from '@/components/tenant/ui';
import { describeLogEntry, LOG_FETCH_LIMIT, QUICKBOOKS_LOG_KEY, splitActivityLog } from '@/lib/quickbooksQuery';
import { quickbooksService } from '@/services/quickbooksService';
import type { QuickBooksLogEntry } from '@/types/quickbooks';

const timeFmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function LogRow({ entry, count }: { entry: QuickBooksLogEntry; count?: number }) {
  return (
    <li className="flex items-start justify-between gap-3 py-2 text-xs">
      <div className="min-w-0">
        <span className="font-semibold text-stone-900 dark:text-white">{describeLogEntry(entry)}</span>
        {entry.message && (
          <span className={entry.status === 'error' ? 'ml-2 text-red-600' : 'ml-2 text-stone-500'}>
            {entry.message}
          </span>
        )}
        {count !== undefined && count > 1 && (
          <span className="ml-2 text-stone-400">repeated {count} times</span>
        )}
      </div>
      <time dateTime={entry.createdAt} className="shrink-0 text-stone-400">
        {timeFmt.format(new Date(entry.createdAt))}
      </time>
    </li>
  );
}

/**
 * What QuickBooks last did, so an admin can see why something failed. Failures and
 * skips that nothing has fixed yet are pulled to the top and folded together, so a
 * big sync (or one problem repeating on every run) cannot push them out of view.
 */
export function QuickBooksActivityList() {
  const logQ = useQuery({
    queryKey: QUICKBOOKS_LOG_KEY,
    queryFn: () => quickbooksService.syncLog(LOG_FETCH_LIMIT),
  });
  const { attention, recent } = useMemo(() => splitActivityLog(logQ.data ?? []), [logQ.data]);

  return (
    <section
      aria-label="QuickBooks recent activity"
      className="mt-6 max-w-2xl rounded-[10px] border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900"
    >
      {logQ.isLoading ? (
        <Spinner label="Loading activity…" />
      ) : logQ.error ? (
        <ErrorNote>{apiErrorMessage(logQ.error, 'Failed to load QuickBooks activity.')}</ErrorNote>
      ) : !logQ.data?.length ? (
        <>
          <h2 className="mb-3 text-sm font-semibold text-stone-950 dark:text-white">Recent activity</h2>
          <p className="text-xs text-stone-500">Nothing yet. Use Check connection to run a first call.</p>
        </>
      ) : (
        <>
          {attention.length > 0 && (
            <div aria-label="QuickBooks items needing attention" className="mb-5">
              <h2 className="mb-1 text-sm font-semibold text-red-700 dark:text-red-400">Needs attention</h2>
              <ul className="divide-y divide-stone-100 dark:divide-stone-800">
                {attention.map(({ entry, count }) => (
                  <LogRow key={entry.id} entry={entry} count={count} />
                ))}
              </ul>
            </div>
          )}
          <h2 className="mb-1 text-sm font-semibold text-stone-950 dark:text-white">Recent activity</h2>
          <ul className="divide-y divide-stone-100 dark:divide-stone-800">
            {recent.map((e) => (
              <LogRow key={e.id} entry={e} />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
