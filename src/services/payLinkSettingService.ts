import { tenantClient } from '@/api/tenantClient';
import type { PayLinkChoice, PayLinkSetting } from '@/types/payLink';

const BASE = '/tenant/integrations/payment-links';

type Response = { success: boolean; setting: PayLinkSetting };

export const payLinkSettingService = {
  get: () => tenantClient.get<Response>(BASE).then((r) => r.data.setting),
  set: (choice: PayLinkChoice) => tenantClient.put<Response>(BASE, { choice }).then((r) => r.data.setting),
};
