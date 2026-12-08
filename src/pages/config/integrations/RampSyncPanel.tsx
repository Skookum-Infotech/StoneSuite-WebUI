import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { apiErrorMessage } from '@/api/tenantClient';
import { describeRampSyncResult, RAMP_LOG_KEY, RAMP_RECORD_KEYS, RAMP_RECORD_STATUS_KEY, RAMP_SYNC_KEY } from '@/lib/rampQuery';
import { rampService } from '@/services/rampService';
import type { RampStatus } from '@/types/ramp';
import { RampAutoSyncRow } from './RampAutoSyncRow';
import { RampVendorOwnerRow } from './RampVendorOwnerRow';
import { RampWebhookRow } from './RampWebhookRow';

interface RampSyncPanelProps {
  status: RampStatus;
  canConfigure: boolean;
}

/**
 * Syncs vendors, vendor bills and their payments with Ramp. A run keeps going when
 * the person leaves the page: the mutation is keyed, so coming back shows it still
 * running (useIsMutating), and its toast arrives wherever they are.
 */
export function RampSyncPanel({ status, canConfigure }: RampSyncPanelProps) {
  const qc = useQueryClient();
  const sync = useMutation({
    mutationKey: RAMP_SYNC_KEY,
    mutationFn: rampService.sync,
    onSuccess: (result) => {
      const { kind, text } = describeRampSyncResult(result);
      toast[kind](text);
    },
    onError: (error) => toast.error(apiErrorMessage(error, 'Could not sync with Ramp.')),
    onSettled: () => {
      [...RAMP_RECORD_KEYS, RAMP_LOG_KEY, RAMP_RECORD_STATUS_KEY].forEach(
        (queryKey) => void qc.invalidateQueries({ queryKey }),
      );
    },
  });
  const running = useIsMutating({ mutationKey: RAMP_SYNC_KEY }) > 0;

  return (
    <section
      aria-label="Ramp sync"
      className="rounded-[10px] border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-stone-950 dark:text-white">Sync</h2>
        {canConfigure && (
          <button
            type="button"
            onClick={() => sync.mutate()}
            disabled={running}
            aria-label="Sync vendor bills with Ramp now"
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-brand px-3.5 py-2 text-xs font-semibold text-stone-950 hover:bg-brand-dark disabled:opacity-50"
          >
            <RefreshCw className={`size-3.5 ${running ? 'animate-spin' : ''}`} aria-hidden="true" />
            {running ? 'Syncing…' : 'Sync now'}
          </button>
        )}
      </div>
      {canConfigure && running && (
        <p className="mt-2 text-xs text-stone-500" aria-live="polite">
          You can leave this page; the sync keeps going and tells you when it is done.
        </p>
      )}
      <ul className="mt-3 list-disc space-y-1 pl-4 text-xs text-stone-500">
        <li>
          Vendor bills made here after you connected go to Ramp as drafts once approved, with their vendor. Nothing is
          paid until someone submits and approves the draft in Ramp. A vendor needs an email to be added there.
        </li>
        <li>
          Bills made in Ramp after you connected come in with their status: one approved or paid there arrives approved
          or paid here, without StoneSuite&apos;s approvers, and posts to the ledger.
        </li>
        <li>A bill is changed where it was made. When Ramp pays a bill, the payment is recorded here.</li>
      </ul>
      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        <RampAutoSyncRow status={status} canConfigure={canConfigure} />
        <RampWebhookRow status={status} canConfigure={canConfigure} />
        <RampVendorOwnerRow status={status} canConfigure={canConfigure} />
      </div>
    </section>
  );
}
