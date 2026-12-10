import { useQuery } from '@tanstack/react-query';
import { apiErrorMessage } from '@/api/tenantClient';
import { BackLink, ErrorNote, PageHeader, Spinner } from '@/components/tenant/ui';
import { useIntegrationStatuses } from '@/hooks/useIntegrationStatuses';
import { useUserPermissions } from '@/hooks/useUserPermissions';
import { SYNC_RULES_KEY } from '@/lib/syncRules';
import { integrationRulesService } from '@/services/integrationRulesService';
import { INTEGRATION_RESOURCE, INTEGRATIONS_PATH } from './integrationsCatalog';
import { PaymentLinkPanel } from './PaymentLinkPanel';
import { SyncCoverageMap } from './SyncCoverageMap';
import { SyncRulePanel } from './SyncRulePanel';

/**
 * Sync options, opened from the top right of the Integrations hub: the rules that
 * decide whose edits come back when more than one app has the same record, which
 * providers invoices get payment links from, and a map of what every integration syncs.
 */
export default function SyncOptionsPage() {
  const statuses = useIntegrationStatuses();
  const { hasPermission } = useUserPermissions();
  const canConfigure = hasPermission(INTEGRATION_RESOURCE, 'configure');
  const rulesQ = useQuery({ queryKey: SYNC_RULES_KEY, queryFn: integrationRulesService.list });

  return (
    <div className="p-6 3xl:p-10 4xl:p-14">
      <PageHeader
        title="Sync options"
        subtitle="Decide which app wins when the same record can be changed in more than one place, and how customers pay invoices."
        action={<BackLink to={INTEGRATIONS_PATH}>Back to Integrations</BackLink>}
      />
      <div className="grid max-w-6xl gap-6">
        {rulesQ.isLoading ? (
          <Spinner label="Loading sync rules…" />
        ) : rulesQ.isError ? (
          <ErrorNote>{apiErrorMessage(rulesQ.error, 'Could not load sync rules.')}</ErrorNote>
        ) : (
          rulesQ.data?.rules.map((rule) => (
            <SyncRulePanel
              key={rule.entity}
              rule={rule}
              connected={rulesQ.data.connected}
              canConfigure={canConfigure}
            />
          ))
        )}
        <PaymentLinkPanel canConfigure={canConfigure} />
        <SyncCoverageMap statuses={statuses} />
      </div>
    </div>
  );
}
