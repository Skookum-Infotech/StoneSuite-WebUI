import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { SalesforceStatus } from '@/types/salesforce';
import { SalesforceAutoSyncRow } from './SalesforceAutoSyncRow';

const { setAutoSync } = vi.hoisted(() => ({ setAutoSync: vi.fn() }));
vi.mock('@/services/salesforceService', () => ({ salesforceService: { setAutoSync } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const base: SalesforceStatus = { configured: true, connected: true, autoSync: true };

function renderRow(status: SalesforceStatus, canConfigure = true) {
  const qc = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <SalesforceAutoSyncRow status={status} canConfigure={canConfigure} />
    </QueryClientProvider>,
  );
}

describe('SalesforceAutoSyncRow', () => {
  beforeEach(() => setAutoSync.mockReset());

  it('turns automatic sync off when the switch is flipped', async () => {
    setAutoSync.mockResolvedValue({ ...base, autoSync: false });
    renderRow(base);
    const toggle = screen.getByRole('switch', { name: 'Sync automatically' });
    expect(toggle).toBeChecked();
    await userEvent.click(toggle);
    await waitFor(() => expect(setAutoSync).toHaveBeenCalledWith(false));
  });

  it('shows off when the backend did not report the setting', () => {
    renderRow({ configured: true, connected: true });
    expect(screen.getByRole('switch', { name: 'Sync automatically' })).not.toBeChecked();
  });

  it('is read-only without Integration Configure access', () => {
    renderRow(base, false);
    expect(screen.getByRole('switch', { name: 'Sync automatically' })).toBeDisabled();
  });
});
