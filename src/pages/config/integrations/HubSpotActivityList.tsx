import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ExternalLink } from 'lucide-react';
import { apiErrorMessage } from '@/api/tenantClient';
import { ErrorNote, Spinner } from '@/components/tenant/ui';
import { describeLogEntry, HUBSPOT_LOG_KEY, HUBSPOT_LOG_LIMIT, hubspotRecordUrl } from '@/lib/hubspotQuery';
import { ACTIVITY_PAGE_SIZE, pageCount, pageSlice } from '@/lib/quickbooksQuery';
import { hubspotService } from '@/services/hubspotService';
import type { HubSpotLogEntry } from '@/types/hubspot';
import { ActivityPager } from './ActivityPager';

const timeFmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

const CARD = 'rounded-[10px] border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900';

function ActivityRow({ entry, hubId }: { entry: HubSpotLogEntry; hubId?: number }) {
  const url = hubspotRecordUrl(hubId, entry.objectType, entry.hsId);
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
      {url && (
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          aria-label="Open this contact in HubSpot"
          className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-stone-600 underline-offset-2 hover:underline dark:text-stone-300"
        >
          Open in HubSpot
          <ExternalLink className="size-3" aria-hidden="true" />
        </a>
      )}
    </li>
  );
}

/** What the HubSpot sync last did, newest first, so an admin can see why something failed. */
export function HubSpotActivityList({ hubId }: { hubId?: number }) {
  const [page, setPage] = useState(0);
  const logQ = useQuery({ queryKey: HUBSPOT_LOG_KEY, queryFn: () => hubspotService.syncLog(HUBSPOT_LOG_LIMIT) });
  const entries = logQ.data ?? [];
  const at = Math.min(page, pageCount(entries.length, ACTIVITY_PAGE_SIZE) - 1);

  return (
    <section aria-label="HubSpot recent activity" className={CARD}>
      <h2 className="text-sm font-semibold text-stone-950 dark:text-white">Recent activity</h2>
      {logQ.isLoading ? (
        <Spinner label="Loading activity…" />
      ) : logQ.error ? (
        <div className="mt-2">
          <ErrorNote>{apiErrorMessage(logQ.error, 'Failed to load HubSpot activity.')}</ErrorNote>
        </div>
      ) : entries.length === 0 ? (
        <p className="mt-2 text-xs text-stone-500">Nothing yet. Use Sync now to send your records to HubSpot.</p>
      ) : (
        <>
          <ul className="mt-1 divide-y divide-stone-100 dark:divide-stone-800">
            {pageSlice(entries, at).map((e) => (
              <ActivityRow key={e.id} entry={e} hubId={hubId} />
            ))}
          </ul>
          <ActivityPager page={at} total={entries.length} onPage={setPage} label="activity" />
        </>
      )}
    </section>
  );
}
