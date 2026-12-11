import { ArrowLeft, ArrowLeftRight, ArrowRight } from 'lucide-react';
import type { IntegrationState } from '@/hooks/useIntegrationStatuses';
import { COVERAGE_INTEGRATIONS, DIRECTION_LABEL, SYNC_COVERAGE, type SyncDirection } from '@/lib/syncCoverage';
import { RULE_COPY } from '@/lib/syncRules';
import { INTEGRATIONS } from './integrationsCatalog';

interface SyncCoverageMapProps {
  /** Each integration's connection state, keyed by catalog id. */
  statuses: Record<string, IntegrationState>;
}

/** What a column says under its name: the real state, so a check that failed never reads as "Not connected". */
const STATE_LABEL: Record<IntegrationState, string> = {
  loading: 'Checking…',
  connected: 'Connected',
  lost: 'Reconnect needed',
  unavailable: 'Unavailable',
  'not-connected': 'Not connected',
  'not-set-up': 'Not set up',
  error: 'Status unavailable',
};

const DIRECTION_ICON: Record<SyncDirection, typeof ArrowLeftRight> = {
  both: ArrowLeftRight,
  out: ArrowRight,
  in: ArrowLeft,
};

/** One direction glyph with its meaning for screen readers. */
function DirectionMark({ direction }: { direction: SyncDirection }) {
  const Icon = DIRECTION_ICON[direction];
  return (
    <span className="inline-flex size-7 items-center justify-center rounded-full bg-brand/15 text-brand-dark">
      <Icon className="size-3.5" aria-hidden="true" />
      <span className="sr-only">{DIRECTION_LABEL[direction]}</span>
    </span>
  );
}

/**
 * Every kind of record each integration syncs, and which way. Columns for
 * integrations that are not connected are faded: nothing travels there today.
 * Rows with a sync rule link to it.
 */
export function SyncCoverageMap({ statuses }: SyncCoverageMapProps) {
  const columns = COVERAGE_INTEGRATIONS.map((id) => {
    const entry = INTEGRATIONS.find((i) => i.id === id);
    const state = statuses[id] ?? 'loading';
    return { id, name: entry?.name ?? id, logo: entry?.logo, live: state === 'connected', label: STATE_LABEL[state] };
  });

  return (
    <section
      aria-labelledby="sync-coverage-heading"
      className="rounded-[10px] border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="sync-coverage-heading" className="text-base font-semibold text-stone-950 dark:text-white">
            What syncs where
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-stone-500">
            Each record and the apps it travels to. Only customers and leads can be changed by more than one app, so
            they are the only ones with a rule.
          </p>
        </div>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-500" aria-label="Legend">
          {(Object.keys(DIRECTION_LABEL) as SyncDirection[]).map((d) => (
            <li key={d} className="inline-flex items-center gap-1.5">
              <DirectionMark direction={d} />
              {DIRECTION_LABEL[d]}
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-5 overflow-x-auto">
        <table className="w-full min-w-[44rem] border-collapse text-sm">
          <thead>
            <tr>
              <th scope="col" className="pb-3 pr-4 text-left text-xs font-medium text-stone-500">
                Record
              </th>
              {columns.map((c) => (
                <th
                  key={c.id}
                  scope="col"
                  className={`px-2 pb-3 text-center text-xs font-medium ${c.live ? 'text-stone-900 dark:text-white' : 'text-stone-400'}`}
                >
                  <span className={`flex flex-col items-center gap-1.5 ${c.live ? '' : 'opacity-50 grayscale'}`}>
                    {c.logo && <img src={c.logo} alt="" className="size-7 object-contain" />}
                    {c.name}
                  </span>
                  <span className="mt-1 block text-[11px] font-normal text-stone-400">
                    {c.label}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {SYNC_COVERAGE.map((row) => (
              <tr key={row.record} className="border-t border-stone-100 dark:border-stone-800">
                <th scope="row" className="py-2.5 pr-4 text-left font-medium text-stone-900 dark:text-white">
                  {row.record}
                  {row.rule && (
                    <a
                      href={`#rule-${row.rule}`}
                      aria-label={`Go to the ${RULE_COPY[row.rule].title} sync rule`}
                      className="ml-2 rounded-full border border-brand/40 px-2 py-0.5 text-[11px] font-medium text-brand-dark hover:bg-brand/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
                    >
                      Has a rule
                    </a>
                  )}
                </th>
                {columns.map((c) => {
                  const d = row.sync[c.id];
                  return (
                    <td key={c.id} className={`px-2 py-2.5 text-center ${c.live ? '' : 'opacity-35'}`}>
                      {d ? <DirectionMark direction={d} /> : <span className="text-stone-300 dark:text-stone-700" aria-label="Not synced">·</span>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
