import { PageHeader } from '@/components/tenant/ui';
import { useIntegrationStatuses } from '@/hooks/useIntegrationStatuses';
import { IntegrationTile } from './IntegrationTile';
import { groupByCategory, INTEGRATIONS } from './integrationsCatalog';

/**
 * Integrations hub — one tile per connected-app integration. Each tile opens that
 * integration's own page, so the sidebar carries a single "Integrations" link no
 * matter how many integrations are added.
 */
export default function IntegrationsPage() {
  const statuses = useIntegrationStatuses();
  return (
    <div className="p-6 3xl:p-10 4xl:p-14">
      <PageHeader
        title="Integrations"
        subtitle="Connect StoneSuite to the other tools your business runs on. Pick one to set it up and manage its sync."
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
