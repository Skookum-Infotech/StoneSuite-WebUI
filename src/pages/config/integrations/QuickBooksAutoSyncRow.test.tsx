import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { QuickBooksStatus } from '@/types/quickbooks';
import { QuickBooksAutoSyncRow } from './QuickBooksAutoSyncRow';

const { setAutoSync } = vi.hoisted(() => ({ setAutoSync: vi.fn() }));
vi.mock('@/services/quickbooksService', () => ({ quickbooksService: { setAutoSync } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const base: QuickBooksStatus = { configured: true, environment: 'sandbox', connected: true, autoSync: true };

function renderRow(status: QuickBooksStatus, canConfigure = true) {
  const qc = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <QuickBooksAutoSyncRow status={status} canConfigure={canConfigure} />
    </QueryClientProvider>,
  );
}

describe('QuickBooksAutoSyncRow', () => {
  beforeEach(() => setAutoSync.mockReset());

  it('says so when nothing has synced yet', () => {
    renderRow(base);
    expect(screen.getByText('Not synced yet')).toBeInTheDocument();
  });

  it('shows how long ago the last sync finished', () => {
    renderRow({ ...base, lastSyncedAt: new Date(Date.now() - 5 * 60_000).toISOString() });
    expect(screen.getByText('Last synced 5m ago')).toBeInTheDocument();
  });

  it('turns automatic sync off when the switch is flipped', async () => {
    setAutoSync.mockResolvedValue({ ...base, autoSync: false });
    renderRow(base);
    const toggle = screen.getByRole('switch', { name: 'Sync customers automatically' });
    expect(toggle).toBeChecked();
    await userEvent.click(toggle);
    await waitFor(() => expect(setAutoSync).toHaveBeenCalledWith(false));
  });

  it('is read-only without Integration Configure access', () => {
    renderRow(base, false);
    expect(screen.getByRole('switch', { name: 'Sync customers automatically' })).toBeDisabled();
  });
});
