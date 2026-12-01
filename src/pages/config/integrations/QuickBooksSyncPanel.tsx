import { RefreshCw } from 'lucide-react';
import type { QuickBooksSyncAction } from '@/hooks/useQuickBooksSync';

interface QuickBooksSyncPanelProps {
  actions: QuickBooksSyncAction[];
}

/**
 * One card per entity, each with its own "Sync now" button, laid out to fill the
 * panel's width. The page only renders it for users with Integration Configure access.
 */
export function QuickBooksSyncPanel({ actions }: QuickBooksSyncPanelProps) {
  return (
    <section
      aria-label="QuickBooks sync"
      className="rounded-[10px] border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900"
    >
      <h2 className="text-sm font-semibold text-stone-950 dark:text-white">Sync now</h2>
      <p className="mt-1 text-xs text-stone-500">
        Run one sync on demand. Each one sends StoneSuite changes to QuickBooks and brings QuickBooks changes back.
      </p>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
        {actions.map((a) => (
          <li
            key={a.id}
            className="flex flex-col justify-between gap-3 rounded-lg border border-stone-200 p-3 dark:border-stone-800"
          >
            <div className="min-w-0">
              <p className="text-sm font-semibold text-stone-900 dark:text-white">{a.noun}</p>
              <p className="mt-0.5 text-xs text-stone-500">{a.blurb}</p>
            </div>
            <button
              type="button"
              onClick={a.run}
              disabled={a.pending}
              aria-label={`Sync ${a.noun.toLowerCase()} with QuickBooks now`}
              className="inline-flex items-center justify-center gap-1.5 self-start rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-stone-950 hover:bg-brand-dark disabled:opacity-50"
            >
              <RefreshCw className={`size-3.5 ${a.pending ? 'animate-spin' : ''}`} aria-hidden="true" />
              {a.pending ? 'Syncing…' : 'Sync now'}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
