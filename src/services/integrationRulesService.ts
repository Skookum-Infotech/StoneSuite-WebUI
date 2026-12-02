import { tenantClient } from '@/api/tenantClient';
import type { SyncRuleChoice, SyncRules } from '@/types/integrationRules';

const BASE = '/tenant/integrations/sync-rules';

export const integrationRulesService = {
  list: () => tenantClient.get<{ success: boolean; rules: SyncRules }>(BASE).then((r) => r.data.rules),
  // Answers with every rule, resolved after the change.
  set: (entity: string, source: SyncRuleChoice) =>
    tenantClient.put<{ success: boolean; rules: SyncRules }>(BASE, { entity, source }).then((r) => r.data.rules),
};
