/** A tenant's Ramp connection, as GET /tenant/integrations/ramp returns it. */
export interface RampStatus {
  /** False while the server has no Ramp app credentials. */
  configured: boolean;
  connected: boolean;
  /** Which Ramp the server talks to: 'sandbox' or 'production'. */
  environment: string;
  businessId?: string;
  businessName?: string;
  /** The Ramp business entity new bills are filed under. */
  entityName?: string;
  /** Scopes Ramp granted at install. */
  scopes?: string[];
  connectedAt?: string;
  connectedBy?: string;
  /**
   * When the provider first refused this connection — StoneSuite was removed on the
   * provider's side, or the grant expired. `connected` stays true (the server still
   * holds the connection) but nothing syncs until someone reconnects.
   */
  lostAt?: string;
  /**
   * Set when the provider refused StoneSuite's own app (deleted, or its client secret
   * rotated): an outage on StoneSuite's side that reconnecting cannot fix. It clears
   * by itself once a check works again.
   */
  appRefusedAt?: string;
  /** Bills are synced a few seconds after they change, and Ramp's changes come in. */
  autoSync: boolean;
  /** The Ramp user who owns the vendors StoneSuite adds there; unset when nobody is chosen. */
  vendorOwnerId?: string;
  vendorOwnerName?: string;
  /** Whether Ramp tells StoneSuite about bill changes as they happen. */
  webhook?: RampWebhookStatus;
}

/**
 * Ramp's webhook for this tenant. `unavailable`: the server has no public HTTPS address
 * Ramp could post to; `pending`: Ramp has it but has not been verified yet.
 */
export type RampWebhookState = 'off' | 'unavailable' | 'pending' | 'active' | 'failed';

export interface RampWebhookStatus {
  state: RampWebhookState;
  /** Why it failed; only on `failed`. */
  message?: string;
  /** When Ramp last posted an event. */
  lastEventAt?: string;
}

/** A Ramp user who can own a vendor. */
export interface RampOwner {
  id: string;
  name: string;
  email: string;
}

/** What Ramp put on the redirect URL; posted to the backend untouched. */
export interface RampCallbackParams {
  code: string;
  state: string;
}

/** One sync attempt, as GET /tenant/integrations/ramp/log returns it. */
export interface RampLogEntry {
  id: number;
  objectType: 'vendor' | 'bill';
  /** 'push' (StoneSuite to Ramp) or 'pull' (Ramp to StoneSuite). */
  direction: 'push' | 'pull';
  /** The StoneSuite record's id; absent when nothing was made here. */
  localId?: string;
  rampId?: string;
  status: 'ok' | 'error' | 'skipped';
  message?: string;
  createdAt: string;
}

/** What one "Sync now" did. */
export interface RampSyncResult {
  /** Drafts made in Ramp. */
  created: number;
  /** Drafts brought up to date, or linked to a bill Ramp already had. */
  updated: number;
  /** Bills brought in from Ramp. */
  imported: number;
  /** Linked bills read again. */
  checked: number;
  failed: number;
  /** Bills left to send on the next run (one run is capped). */
  remaining: number;
}

/** What syncing one record did. */
export interface RampRecordResult {
  action: 'created' | 'updated' | 'linked' | 'unchanged';
  rampId: string;
}

/** The record types that carry a Ramp badge. */
export type RampRecordEntity = 'vendor' | 'vendor_bill';

/** Where a bill stands in Ramp. */
export type RampBillState = 'pending' | 'approved' | 'paying' | 'payerror' | 'paid' | 'void';

/** Where one vendor or vendor bill stands with Ramp. */
export interface RampRecordStatus {
  id: string;
  /** `not_synced`: not in Ramp yet, and nothing is wrong. */
  state: 'synced' | 'failed' | 'not_synced';
  rampId?: string;
  /** Bills only: which system the bill was made in. */
  origin?: 'stonesuite' | 'ramp';
  /** True while the bill is still a draft in Ramp. */
  draft?: boolean;
  rampState?: RampBillState;
  /** The record's page in Ramp. */
  url?: string;
  lastSyncedAt?: string;
  /** What is wrong; only on `failed`. */
  message?: string;
}

/** GET .../record-status. `connected` is false while Ramp is not connected, with no records. */
export interface RampRecordStatusResult {
  connected: boolean;
  records: RampRecordStatus[];
}
