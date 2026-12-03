/** A tenant's Salesforce connection, as GET /tenant/integrations/salesforce returns it. */
export interface SalesforceStatus {
  /** False while the server has no Salesforce app credentials. */
  configured: boolean;
  connected: boolean;
  /** The connected org's id (the first part of its identity URL). */
  orgId?: string;
  /** Where every API call for this org goes; can change if the org moves instances. */
  instanceUrl?: string;
  /** Scopes the org granted at install. */
  scopes?: string[];
  connectedAt?: string;
  connectedBy?: string;
  /** Records are pushed a few seconds after they change, and Salesforce edits come back. */
  autoSync?: boolean;
}

/** What Salesforce put on the redirect URL; posted to the backend untouched. */
export interface SalesforceCallbackParams {
  code: string;
  state: string;
}
