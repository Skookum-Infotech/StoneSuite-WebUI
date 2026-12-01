import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { QuickBooksRecordStatusResult } from '@/types/quickbooks';
import { QuickBooksSyncBadge } from './QuickBooksSyncBadge';

const { recordStatus, hasPermission } = vi.hoisted(() => ({ recordStatus: vi.fn(), hasPermission: vi.fn() }));
vi.mock('@/services/quickbooksService', () => ({ quickbooksService: { recordStatus } }));
vi.mock('@/hooks/useUserPermissions', () => ({ useUserPermissions: () => ({ hasPermission }) }));

const iso = (minutesAgo: number) => new Date(Date.now() - minutesAgo * 60_000).toISOString();

function renderBadge() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <QuickBooksSyncBadge entityType="invoice" recordId="inv-1" />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function answer(result: QuickBooksRecordStatusResult) {
  recordStatus.mockResolvedValue(result);
}

describe('QuickBooksSyncBadge', () => {
  // Braces matter: vitest runs a function returned from a hook as cleanup, and mockReset returns the mock.
  beforeEach(() => {
    recordStatus.mockReset();
    hasPermission.mockReset();
    hasPermission.mockReturnValue(false);
  });

  it('asks about the one record it is on', async () => {
    answer({ connected: true, records: [{ id: 'inv-1', state: 'synced', lastSyncedAt: iso(5) }] });
    renderBadge();
    await screen.findByRole('button', { name: /QuickBooks sync status/ });
    expect(recordStatus).toHaveBeenCalledWith('invoice', ['inv-1']);
  });

  it('shows how long ago a linked record last synced', async () => {
    answer({ connected: true, records: [{ id: 'inv-1', state: 'synced', lastSyncedAt: iso(5) }] });
    renderBadge();
    expect(await screen.findByRole('button', { name: 'QuickBooks sync status: Synced 5m ago' })).toBeInTheDocument();
  });

  it('says a record that was never sent is not in QuickBooks', async () => {
    answer({ connected: true, records: [{ id: 'inv-1', state: 'not_synced' }] });
    renderBadge();
    expect(await screen.findByRole('button', { name: 'QuickBooks sync status: Not in QuickBooks' })).toBeInTheDocument();
  });

  it('shows nothing while QuickBooks is not connected', async () => {
    answer({ connected: false, records: [] });
    renderBadge();
    await vi.waitFor(() => expect(recordStatus).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: /QuickBooks sync status/ })).not.toBeInTheDocument();
  });

  it('shows nothing when the lookup fails, instead of an error', async () => {
    recordStatus.mockImplementation(async () => {
      throw new Error('boom');
    });
    renderBadge();
    await vi.waitFor(() => expect(recordStatus).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: /QuickBooks sync status/ })).not.toBeInTheDocument();
  });

  it('explains a failure and offers Sync now only to someone who can configure', async () => {
    answer({
      connected: true,
      records: [{ id: 'inv-1', state: 'failed', message: 'Skipped Invoice 7: its customer is not in QuickBooks' }],
    });
    hasPermission.mockImplementation((_resource: string, action: string) => action === 'configure');
    renderBadge();
    await userEvent.click(await screen.findByRole('button', { name: 'QuickBooks sync status: Sync failed' }));
    expect(await screen.findByText(/its customer is not in QuickBooks/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sync everything with QuickBooks now' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Open QuickBooks activity' })).not.toBeInTheDocument();
  });

  it('offers no action to someone who can only view the record', async () => {
    answer({ connected: true, records: [{ id: 'inv-1', state: 'failed', message: 'nope' }] });
    renderBadge();
    await userEvent.click(await screen.findByRole('button', { name: 'QuickBooks sync status: Sync failed' }));
    expect(await screen.findByText('nope')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sync everything with QuickBooks now' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Open QuickBooks activity' })).not.toBeInTheDocument();
  });

  it('links someone who can read integrations to the QuickBooks page', async () => {
    answer({ connected: true, records: [{ id: 'inv-1', state: 'not_synced' }] });
    hasPermission.mockImplementation((_resource: string, action: string) => action === 'read');
    renderBadge();
    await userEvent.click(await screen.findByRole('button', { name: /QuickBooks sync status/ }));
    expect(await screen.findByRole('link', { name: 'Open QuickBooks activity' })).toHaveAttribute(
      'href',
      '/config/integrations/quickbooks',
    );
  });
});
