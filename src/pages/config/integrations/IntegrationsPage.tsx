import { PageHeader } from '@/components/tenant/ui';
import { useIntegrationStatuses } from '@/hooks/useIntegrationStatuses';
import { useUserPermissions } from '@/hooks/useUserPermissions';
import { IntegrationTile } from './IntegrationTile';
import { groupByCategory, INTEGRATIONS, INTEGRATION_RESOURCE } from './integrationsCatalog';
import { SyncRulesCard } from './SyncRulesCard';

/**
 * Integrations hub — one tile per connected-app integration. Each tile opens that
 * integration's own page, so the sidebar carries a single "Integrations" link no
 * matter how many integrations are added. Below the tiles, once something is
 * connected, the sync rules that span integrations.
 */
export default function IntegrationsPage() {
  const statuses = useIntegrationStatuses();
  const { hasPermission } = useUserPermissions();
  const canConfigure = hasPermission(INTEGRATION_RESOURCE, 'configure');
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
        <SyncRulesCard canConfigure={canConfigure} />
      </div>
    </div>
  );
}
