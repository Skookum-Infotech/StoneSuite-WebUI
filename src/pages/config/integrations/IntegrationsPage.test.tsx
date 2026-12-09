import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { HubSpotStatus } from '@/types/hubspot';
import type { QuickBooksStatus } from '@/types/quickbooks';
import IntegrationsPage from './IntegrationsPage';
import { groupByCategory, INTEGRATIONS, type IntegrationEntry } from './integrationsCatalog';

const { getStatus, getHubSpotStatus } = vi.hoisted(() => ({ getStatus: vi.fn(), getHubSpotStatus: vi.fn() }));
vi.mock('@/services/quickbooksService', () => ({ quickbooksService: { getStatus } }));
vi.mock('@/services/hubspotService', () => ({ hubspotService: { getStatus: getHubSpotStatus } }));
vi.mock('@/services/rampService', () => ({
  rampService: { getStatus: vi.fn().mockResolvedValue({ configured: true, connected: true, autoSync: false }) },
}));

const base: QuickBooksStatus = { configured: true, environment: 'sandbox', connected: true, autoSync: true };
const hubspotBase: HubSpotStatus = { configured: true, connected: true };

function renderHub() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <IntegrationsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('IntegrationsPage', () => {
  // Braces matter: vitest runs a function returned from a hook as cleanup, and mockReset returns the mock.
  beforeEach(() => {
    getStatus.mockReset();
    getHubSpotStatus.mockReset();
    getHubSpotStatus.mockResolvedValue(hubspotBase);
  });

  it.each([
    [{ ...base }, 'Connected'],
    [{ ...base, connected: false }, 'Not connected'],
    [{ ...base, configured: false, connected: false }, 'Not set up on this server'],
    // Removed from inside QuickBooks: the server still holds the row, but QuickBooks refuses it.
    [{ ...base, lostAt: '2026-12-09T10:00:00Z' }, 'Disconnected on their side. Reconnect'],
  ])('shows the QuickBooks tile as %j -> %s', async (status, label) => {
    getStatus.mockResolvedValue(status);
    renderHub();
    const tile = await screen.findByRole('link', { name: new RegExp(`QuickBooks Online: ${label}`) });
    expect(within(tile).getByText(label)).toBeInTheDocument();
  });

  it.each([
    [{ ...hubspotBase }, 'Connected'],
    [{ ...hubspotBase, connected: false }, 'Not connected'],
    [{ ...hubspotBase, configured: false, connected: false }, 'Not set up on this server'],
  ])('shows the HubSpot tile as %j -> %s', async (status, label) => {
    getStatus.mockResolvedValue(base);
    getHubSpotStatus.mockResolvedValue(status);
    renderHub();
    const tile = await screen.findByRole('link', { name: new RegExp(`HubSpot: ${label}`) });
    expect(within(tile).getByText(label)).toBeInTheDocument();
  });

  it('links each tile to its own page', async () => {
    getStatus.mockResolvedValue(base);
    renderHub();
    const qb = await screen.findByRole('link', { name: /QuickBooks Online/ });
    expect(qb).toHaveAttribute('href', '/config/integrations/quickbooks');
    const hs = await screen.findByRole('link', { name: /HubSpot/ });
    expect(hs).toHaveAttribute('href', '/config/integrations/hubspot');
    const ramp = await screen.findByRole('link', { name: /Ramp: Connected/ });
    expect(ramp).toHaveAttribute('href', '/config/integrations/ramp');
  });

  it('links to Sync options from the top right', async () => {
    getStatus.mockResolvedValue(base);
    renderHub();
    expect(await screen.findByRole('link', { name: 'Open sync options' })).toHaveAttribute(
      'href',
      '/config/integrations/sync-options',
    );
  });

  it('says the status is unavailable when the lookup fails', async () => {
    getStatus.mockImplementation(async () => {
      throw new Error('boom');
    });
    renderHub();
    const tile = await screen.findByRole('link', { name: /QuickBooks Online: Status unavailable/ });
    expect(within(tile).getByText('Status unavailable')).toBeInTheDocument();
  });
});

describe('groupByCategory', () => {
  const entry = (id: string, category: string): IntegrationEntry => ({ ...INTEGRATIONS[0], id, category });

  it('groups in first-seen order', () => {
    const got = groupByCategory([entry('a', 'Accounting'), entry('b', 'Email'), entry('c', 'Accounting')]);
    expect(got.map((g) => [g.category, g.entries.map((e) => e.id)])).toEqual([
      ['Accounting', ['a', 'c']],
      ['Email', ['b']],
    ]);
  });
});
