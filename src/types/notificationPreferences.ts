// The caller's channel preferences on stonesuite-notify, GET /api/preferences.
export interface NotificationChannels {
  emailEnabled: boolean;
  inAppEnabled: boolean;
  pushEnabled: boolean;
}

export interface NotificationPreferences {
  /** The caller's own choices merged over the workspace defaults. */
  effective: NotificationChannels;
  /** Only the channels the caller has set explicitly. */
  overrides: Partial<NotificationChannels>;
}
