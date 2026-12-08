import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { apiErrorMessage } from '@/api/tenantClient';
import { ErrorNote, Spinner } from '@/components/tenant/ui';
import { ACTIVITY_PAGE_SIZE, pageCount, pageSlice } from '@/lib/quickbooksQuery';
import { describeRampLogEntry, RAMP_LOG_KEY, RAMP_LOG_LIMIT, rampLogRecordPath } from '@/lib/rampQuery';
import { rampService } from '@/services/rampService';
import type { RampLogEntry } from '@/types/ramp';
import { ActivityPager } from './ActivityPager';

const timeFmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

const CARD = 'rounded-[10px] border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900';

function ActivityRow({ entry }: { entry: RampLogEntry }) {
  const path = rampLogRecordPath(entry);
  return (
    <li className="py-2.5">
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 text-xs font-semibold text-stone-900 dark:text-white">{describeRampLogEntry(entry)}</p>
        <time dateTime={entry.createdAt} className="shrink-0 text-xs text-stone-400">
          {timeFmt.format(new Date(entry.createdAt))}
        </time>
      </div>
      {entry.message && (
        <p className={`mt-0.5 break-words text-xs ${entry.status === 'error' ? 'text-red-600' : 'text-stone-500'}`}>
          {entry.message}
        </p>
      )}
      {path && (
        <Link
          to={path}
          aria-label="Open this record"
          className="mt-0.5 inline-block text-xs font-medium text-stone-600 underline-offset-2 hover:underline dark:text-stone-300"
        >
          Open record
        </Link>
      )}
    </li>
  );
}

/** What the Ramp sync last did, newest first, so an admin can see why something failed. */
export function RampActivityList() {
  const [page, setPage] = useState(0);
  const logQ = useQuery({ queryKey: RAMP_LOG_KEY, queryFn: () => rampService.syncLog(RAMP_LOG_LIMIT) });
  const entries = logQ.data ?? [];
  const at = Math.min(page, pageCount(entries.length, ACTIVITY_PAGE_SIZE) - 1);

  return (
    <section aria-label="Ramp recent activity" className={CARD}>
      <h2 className="text-sm font-semibold text-stone-950 dark:text-white">Recent activity</h2>
      {logQ.isLoading ? (
        <Spinner label="Loading activity…" />
      ) : logQ.error ? (
        <div className="mt-2">
          <ErrorNote>{apiErrorMessage(logQ.error, 'Failed to load Ramp activity.')}</ErrorNote>
        </div>
      ) : entries.length === 0 ? (
        <p className="mt-2 text-xs text-stone-500">Nothing yet. Use Sync now to bring StoneSuite and Ramp in step.</p>
      ) : (
        <>
          <ul className="mt-1 divide-y divide-stone-100 dark:divide-stone-800">
            {pageSlice(entries, at).map((e) => (
              <ActivityRow key={e.id} entry={e} />
            ))}
          </ul>
          <ActivityPager page={at} total={entries.length} onPage={setPage} label="activity" />
        </>
      )}
    </section>
  );
}
