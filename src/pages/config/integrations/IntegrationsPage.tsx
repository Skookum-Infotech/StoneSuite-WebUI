import { Link } from 'react-router-dom';
import { SlidersHorizontal } from 'lucide-react';
import { PageHeader } from '@/components/tenant/ui';
import { useIntegrationStatuses } from '@/hooks/useIntegrationStatuses';
import { IntegrationTile } from './IntegrationTile';
import { groupByCategory, INTEGRATIONS, SYNC_OPTIONS_PATH } from './integrationsCatalog';

/**
 * Integrations hub — one tile per connected-app integration. Each tile opens that
 * integration's own page, so the sidebar carries a single "Integrations" link no
 * matter how many integrations are added. The sync rules that span integrations
 * live on their own page, linked from the top right.
 */
export default function IntegrationsPage() {
  const statuses = useIntegrationStatuses();
  return (
    <div className="p-6 3xl:p-10 4xl:p-14">
      <PageHeader
        title="Integrations"
        subtitle="Connect StoneSuite to the other tools your business runs on. Pick one to set it up and manage its sync."
        action={
          <Link
            to={SYNC_OPTIONS_PATH}
            aria-label="Open sync options"
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:border-brand hover:text-stone-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 dark:border-stone-700 dark:text-stone-200 dark:hover:text-white"
          >
            <SlidersHorizontal className="size-3.5" aria-hidden="true" />
            Sync options
          </Link>
        }
      />
      <div className="space-y-8">
        {groupByCategory(INTEGRATIONS).map(({ category, entries }) => (
          <section key={category} aria-label={category}>
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-stone-500">{category}</h2>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 3xl:grid-cols-4">
              {entries.map((entry) => (
                <IntegrationTile key={entry.id} entry={entry} state={statuses[entry.id] ?? 'loading'} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
