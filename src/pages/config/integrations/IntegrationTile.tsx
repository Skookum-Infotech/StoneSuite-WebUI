import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { IntegrationState } from '@/hooks/useIntegrationStatuses';
import type { IntegrationEntry } from './integrationsCatalog';

interface IntegrationTileProps {
  entry: IntegrationEntry;
  state: IntegrationState;
}

const STATE_LABEL: Record<IntegrationState, string> = {
  loading: 'Checking…',
  connected: 'Connected',
  lost: 'Disconnected on their side. Reconnect',
  unavailable: 'Unavailable right now. Our team has been alerted',
  'not-connected': 'Not connected',
  'not-set-up': 'Not set up on this server',
  error: 'Status unavailable',
};

const STATE_DOT: Record<IntegrationState, string> = {
  loading: 'bg-stone-300 dark:bg-stone-600',
  connected: 'bg-emerald-500',
  lost: 'bg-red-500',
  unavailable: 'bg-amber-500',
  'not-connected': 'bg-stone-400',
  'not-set-up': 'bg-amber-500',
  error: 'bg-red-500',
};

/** One integration on the hub: its name, what it does and whether it is connected. Opens its page. */
export function IntegrationTile({ entry, state }: IntegrationTileProps) {
  return (
    <Link
      to={entry.to}
      aria-label={`${entry.name}: ${STATE_LABEL[state]}. Open settings`}
      className="group flex h-full flex-col gap-4 rounded-2xl border border-stone-200 bg-white p-5 transition-colors hover:border-brand focus-visible:border-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 dark:border-stone-800 dark:bg-stone-900"
    >
      <div className="flex items-start justify-between gap-3">
        <img src={entry.logo} alt="" className="size-12 object-contain" />
        <ArrowRight
          className="size-4 text-stone-400 transition-transform group-hover:translate-x-0.5 group-hover:text-stone-700 dark:group-hover:text-stone-200"
          aria-hidden="true"
        />
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="text-sm font-bold text-stone-900 dark:text-white">{entry.name}</h3>
        <p className="mt-1 text-xs leading-relaxed text-stone-500">{entry.description}</p>
      </div>
      <span className="inline-flex items-center gap-2 self-start rounded-full bg-stone-100 px-2.5 py-1 text-xs font-medium text-stone-600 dark:bg-stone-800 dark:text-stone-300">
        <span className={`size-1.5 rounded-full ${STATE_DOT[state]}`} aria-hidden="true" />
        {STATE_LABEL[state]}
      </span>
    </Link>
  );
}
