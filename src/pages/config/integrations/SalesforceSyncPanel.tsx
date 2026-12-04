import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { apiErrorMessage } from '@/api/tenantClient';
import {
  describeSalesforceSyncResult,
  SALESFORCE_LOG_KEY,
  SALESFORCE_RECORD_STATUS_KEY,
  SALESFORCE_SYNC_KEY,
} from '@/lib/salesforceQuery';
import { salesforceService } from '@/services/salesforceService';
import type { SalesforceStatus } from '@/types/salesforce';
import { SalesforceAutoSyncRow } from './SalesforceAutoSyncRow';

interface SalesforceSyncPanelProps {
  status: SalesforceStatus;
  canConfigure: boolean;
}

/**
 * Syncs leads, prospects and customers with Salesforce both ways: edits and new
 * Leads made there come in first, then what changed here is sent. A lead is a
 * Salesforce Lead, which converts to an Account and Contact once it becomes a
 * prospect, with no Opportunity.
 *
 * A run keeps going when the person leaves the page: the mutation is keyed, so
 * coming back shows it still running (useIsMutating), and its toast arrives
 * wherever they are.
 */
export function SalesforceSyncPanel({ status, canConfigure }: SalesforceSyncPanelProps) {
  const qc = useQueryClient();
  const sync = useMutation({
    mutationKey: SALESFORCE_SYNC_KEY,
    mutationFn: salesforceService.sync,
    onSuccess: (result) => {
      const { kind, text } = describeSalesforceSyncResult(result);
      toast[kind](text);
    },
    onError: (error) => toast.error(apiErrorMessage(error, 'Could not sync with Salesforce.')),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: SALESFORCE_LOG_KEY });
      // Every record's badge may have moved.
      void qc.invalidateQueries({ queryKey: SALESFORCE_RECORD_STATUS_KEY });
    },
  });
  const running = useIsMutating({ mutationKey: SALESFORCE_SYNC_KEY }) > 0;

  return (
    <section
      aria-label="Salesforce sync"
      className="flex flex-col rounded-[10px] border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900"
    >
      <h2 className="text-sm font-semibold text-stone-950 dark:text-white">Sync</h2>
      <p className="mt-1 text-xs text-stone-500">
        Each lead becomes a Salesforce Lead. When it becomes a prospect, that Lead converts to an Account and Contact
        (no Opportunity is created); becoming a customer only changes the Account&apos;s Type.
      </p>
      <p className="mt-2 text-xs text-stone-500">
        Each sync also brings in contact details edited in Salesforce, and Leads created there since you connected.
      </p>
      <p className="mt-2 text-xs text-stone-500">
        If both sides change the same detail, the later edit is kept. Converting a Lead in Salesforce does not move it
        on here: convert it in StoneSuite too.
      </p>
      <SalesforceAutoSyncRow status={status} canConfigure={canConfigure} />
      {canConfigure && (
        <div className="mt-4">
          <button
            type="button"
            onClick={() => sync.mutate()}
            disabled={running}
            aria-label="Sync leads, prospects and customers with Salesforce now"
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-brand px-3.5 py-2 text-xs font-semibold text-stone-950 hover:bg-brand-dark disabled:opacity-50"
          >
            <RefreshCw className={`size-3.5 ${running ? 'animate-spin' : ''}`} aria-hidden="true" />
            {running ? 'Syncing…' : 'Sync now'}
          </button>
          {running && (
            <p className="mt-2 text-xs text-stone-500" aria-live="polite">
              You can leave this page; the sync keeps going and tells you when it is done.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
