import { useQuery } from '@tanstack/react-query';
import { apiErrorMessage } from '@/api/tenantClient';
import { ErrorNote, Spinner } from '@/components/tenant/ui';
import { describeLogEntry, QUICKBOOKS_LOG_KEY } from '@/lib/quickbooksQuery';
import { quickbooksService } from '@/services/quickbooksService';

const LOG_LIMIT = 10;
const timeFmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

/** The newest sync attempts, so an admin can see what QuickBooks last did and why something failed. */
export function QuickBooksActivityList() {
  const logQ = useQuery({
    queryKey: QUICKBOOKS_LOG_KEY,
    queryFn: () => quickbooksService.syncLog(LOG_LIMIT),
  });

  return (
    <section
      aria-label="QuickBooks recent activity"
      className="mt-6 max-w-2xl rounded-[10px] border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900"
    >
      <h2 className="mb-3 text-sm font-semibold text-stone-950 dark:text-white">Recent activity</h2>
      {logQ.isLoading ? (
        <Spinner label="Loading activity…" />
      ) : logQ.error ? (
        <ErrorNote>{apiErrorMessage(logQ.error, 'Failed to load QuickBooks activity.')}</ErrorNote>
      ) : !logQ.data?.length ? (
        <p className="text-xs text-stone-500">Nothing yet. Use Check connection to run a first call.</p>
      ) : (
        <ul className="divide-y divide-stone-100 dark:divide-stone-800">
          {logQ.data.map((e) => (
            <li key={e.id} className="flex items-start justify-between gap-3 py-2 text-xs">
              <div className="min-w-0">
                <span className="font-semibold text-stone-900 dark:text-white">{describeLogEntry(e)}</span>
                {e.message && (
                  <span className={e.status === 'error' ? 'ml-2 text-red-600' : 'ml-2 text-stone-500'}>
                    {e.message}
                  </span>
                )}
              </div>
              <time dateTime={e.createdAt} className="shrink-0 text-stone-400">
                {timeFmt.format(new Date(e.createdAt))}
              </time>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
