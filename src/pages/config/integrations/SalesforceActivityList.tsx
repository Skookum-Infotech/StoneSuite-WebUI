import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ExternalLink } from 'lucide-react';
import { apiErrorMessage } from '@/api/tenantClient';
import { ErrorNote, Spinner } from '@/components/tenant/ui';
import { ACTIVITY_PAGE_SIZE, pageCount, pageSlice } from '@/lib/quickbooksQuery';
import {
  describeSalesforceLogEntry,
  SALESFORCE_LOG_KEY,
  SALESFORCE_LOG_LIMIT,
  salesforceRecordUrl,
} from '@/lib/salesforceQuery';
import { salesforceService } from '@/services/salesforceService';
import type { SalesforceLogEntry } from '@/types/salesforce';
import { ActivityPager } from './ActivityPager';

const timeFmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

const CARD = 'rounded-[10px] border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900';

function ActivityRow({ entry, instanceUrl }: { entry: SalesforceLogEntry; instanceUrl?: string }) {
  const url = salesforceRecordUrl(instanceUrl, entry.objectType, entry.sfId);
  return (
    <li className="py-2.5">
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 text-xs font-semibold text-stone-900 dark:text-white">{describeSalesforceLogEntry(entry)}</p>
        <time dateTime={entry.createdAt} className="shrink-0 text-xs text-stone-400">
          {timeFmt.format(new Date(entry.createdAt))}
        </time>
      </div>
      {entry.message && (
        <p className={`mt-0.5 break-words text-xs ${entry.status === 'error' ? 'text-red-600' : 'text-stone-500'}`}>
          {entry.message}
        </p>
      )}
      {url && (
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          aria-label="Open this record in Salesforce"
          className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-stone-600 underline-offset-2 hover:underline dark:text-stone-300"
        >
          Open in Salesforce
          <ExternalLink className="size-3" aria-hidden="true" />
        </a>
      )}
    </li>
  );
}

/** What the Salesforce sync last did, newest first, so an admin can see why something failed. */
export function SalesforceActivityList({ instanceUrl }: { instanceUrl?: string }) {
  const [page, setPage] = useState(0);
  const logQ = useQuery({
    queryKey: SALESFORCE_LOG_KEY,
    queryFn: () => salesforceService.syncLog(SALESFORCE_LOG_LIMIT),
  });
  const entries = logQ.data ?? [];
  const at = Math.min(page, pageCount(entries.length, ACTIVITY_PAGE_SIZE) - 1);

  return (
    <section aria-label="Salesforce recent activity" className={CARD}>
      <h2 className="text-sm font-semibold text-stone-950 dark:text-white">Recent activity</h2>
      {logQ.isLoading ? (
        <Spinner label="Loading activity…" />
      ) : logQ.error ? (
        <div className="mt-2">
          <ErrorNote>{apiErrorMessage(logQ.error, 'Failed to load Salesforce activity.')}</ErrorNote>
        </div>
      ) : entries.length === 0 ? (
        <p className="mt-2 text-xs text-stone-500">Nothing yet. Use Sync now to bring StoneSuite and Salesforce in step.</p>
      ) : (
        <>
          <ul className="mt-1 divide-y divide-stone-100 dark:divide-stone-800">
            {pageSlice(entries, at).map((e) => (
              <ActivityRow key={e.id} entry={e} instanceUrl={instanceUrl} />
            ))}
          </ul>
          <ActivityPager page={at} total={entries.length} onPage={setPage} label="activity" />
        </>
      )}
    </section>
  );
}
