import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { SyncCoverageMap } from './SyncCoverageMap';

describe('SyncCoverageMap', () => {
  it('labels each column with its real connection state', () => {
    render(
      <SyncCoverageMap
        statuses={{
          quickbooks: 'connected',
          hubspot: 'lost',
          salesforce: 'error',
          ramp: 'not-connected',
          stripe: 'loading',
        }}
      />,
    );
    const header = (name: string) => screen.getByRole('columnheader', { name: new RegExp(name) });
    expect(within(header('QuickBooks')).getByText('Connected')).toBeInTheDocument();
    expect(within(header('HubSpot')).getByText('Reconnect needed')).toBeInTheDocument();
    expect(within(header('Salesforce')).getByText('Status unavailable')).toBeInTheDocument();
    expect(within(header('Ramp')).getByText('Not connected')).toBeInTheDocument();
    expect(within(header('Stripe')).getByText('Checking…')).toBeInTheDocument();
    expect(within(header('Square')).getByText('Checking…')).toBeInTheDocument();
  });
});
