import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { HubSpotStatus } from '@/types/hubspot';
import { HubSpotAutoSyncRow } from './HubSpotAutoSyncRow';

const { setAutoSync } = vi.hoisted(() => ({ setAutoSync: vi.fn() }));
vi.mock('@/services/hubspotService', () => ({ hubspotService: { setAutoSync } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const base: HubSpotStatus = { configured: true, connected: true, autoSync: true };

function renderRow(status: HubSpotStatus, canConfigure = true) {
  const qc = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <HubSpotAutoSyncRow status={status} canConfigure={canConfigure} />
    </QueryClientProvider>,
  );
}

describe('HubSpotAutoSyncRow', () => {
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
