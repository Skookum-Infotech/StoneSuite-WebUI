import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { QuickBooksStatus } from '@/types/quickbooks';
import IntegrationsPage from './IntegrationsPage';
import { groupByCategory, INTEGRATIONS, type IntegrationEntry } from './integrationsCatalog';

const { getStatus } = vi.hoisted(() => ({ getStatus: vi.fn() }));
vi.mock('@/services/quickbooksService', () => ({ quickbooksService: { getStatus } }));

const base: QuickBooksStatus = { configured: true, environment: 'sandbox', connected: true, autoSync: true };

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
  });

  it.each([
    [{ ...base }, 'Connected'],
    [{ ...base, connected: false }, 'Not connected'],
    [{ ...base, configured: false, connected: false }, 'Not set up on this server'],
  ])('shows the QuickBooks tile as %j -> %s', async (status, label) => {
    getStatus.mockResolvedValue(status);
    renderHub();
    expect(await screen.findByText(label)).toBeInTheDocument();
  });

  it('links the QuickBooks tile to its own page', async () => {
    getStatus.mockResolvedValue(base);
    renderHub();
    const tile = await screen.findByRole('link', { name: /QuickBooks Online/ });
    expect(tile).toHaveAttribute('href', '/config/integrations/quickbooks');
  });

  it('says the status is unavailable when the lookup fails', async () => {
    getStatus.mockImplementation(async () => {
      throw new Error('boom');
    });
    renderHub();
    expect(await screen.findByText('Status unavailable')).toBeInTheDocument();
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
