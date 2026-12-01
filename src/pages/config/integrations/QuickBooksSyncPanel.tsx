import { RefreshCw } from 'lucide-react';
import { ENTITY_ORDER_NOTE, type QuickBooksSyncAction } from '@/hooks/useQuickBooksSync';
import type { QuickBooksStatus } from '@/types/quickbooks';
import { QuickBooksAutoSyncRow } from './QuickBooksAutoSyncRow';

interface QuickBooksSyncPanelProps {
  status: QuickBooksStatus;
  canConfigure: boolean;
  action: QuickBooksSyncAction;
}

/**
 * Everything about keeping the two in step: the automatic switch, and the one "Sync
 * now" button. It is one button and not six because a record can only sync once the
 * records it points at have, so the entities always run in order — see
 * useQuickBooksSync. Someone without Integration Configure still sees the state, just
 * not the button.
 */
export function QuickBooksSyncPanel({ status, canConfigure, action }: QuickBooksSyncPanelProps) {
  return (
    <section
      aria-label="QuickBooks sync"
      className="flex h-full flex-col rounded-[10px] border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900"
    >
      <h2 className="text-sm font-semibold text-stone-950 dark:text-white">Sync</h2>
      <QuickBooksAutoSyncRow status={status} canConfigure={canConfigure} />
      {canConfigure && (
        <div className="mt-auto pt-5">
          <p className="text-xs text-stone-500">
            {status.webhooks
              ? 'Changes made in QuickBooks arrive on their own. Use Sync now after fixing something a sync skipped, or to send everything at once.'
              : 'Sends StoneSuite changes to QuickBooks and brings QuickBooks changes back.'}
          </p>
          <button
            type="button"
            onClick={action.run}
            disabled={action.pending}
            aria-label="Sync everything with QuickBooks now"
            className="mt-3 inline-flex items-center justify-center gap-1.5 rounded-lg bg-brand px-3.5 py-2 text-xs font-semibold text-stone-950 hover:bg-brand-dark disabled:opacity-50"
          >
            <RefreshCw className={`size-3.5 ${action.pending ? 'animate-spin' : ''}`} aria-hidden="true" />
            {action.pending ? `Syncing ${action.current?.toLowerCase() ?? 'everything'}…` : 'Sync now'}
          </button>
          <p className="mt-3 text-xs text-stone-500" aria-live="polite">
            <span className="font-medium text-stone-600 dark:text-stone-300">In order:</span> {ENTITY_ORDER_NOTE}. Each
            one needs the one before it, so they always run together.
          </p>
        </div>
      )}
    </section>
  );
}
