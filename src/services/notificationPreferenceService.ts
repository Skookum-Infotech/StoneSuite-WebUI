import { notifyClient } from '@/api/notifyClient';
import type { NotificationPreferences } from '@/types/notificationPreferences';

// The caller's own preferences on stonesuite-notify. The user and tenant come from the JWT.
export const notificationPreferenceService = {
  get: (): Promise<NotificationPreferences> =>
    notifyClient
      .get<{ success: boolean; data: NotificationPreferences }>('/api/preferences')
      .then((r) => r.data.data),

  // A partial update: channels left out of the body are unchanged. The response carries no data.
  setEmailEnabled: (emailEnabled: boolean): Promise<void> =>
    notifyClient.put('/api/preferences', { emailEnabled }).then(() => undefined),
};
