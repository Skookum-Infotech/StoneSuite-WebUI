import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { RampRecordStatus } from '@/types/ramp';
import { RampSyncBadge } from './RampSyncBadge';

const { recordStatus, syncRecord, hasPermission, toastSuccess, toastError } = vi.hoisted(() => ({
  recordStatus: vi.fn(),
  syncRecord: vi.fn(),
  hasPermission: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));
vi.mock('@/services/rampService', () => ({ rampService: { recordStatus, syncRecord } }));
vi.mock('@/hooks/useUserPermissions', () => ({ useUserPermissions: () => ({ hasPermission }) }));
vi.mock('sonner', () => ({ toast: { success: toastSuccess, error: toastError } }));

const BADGE = /Ramp sync status/;

function renderBadge() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <RampSyncBadge entityType="vendor_bill" recordId="b1" />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function answer(record: Omit<RampRecordStatus, 'id'>) {
  recordStatus.mockResolvedValue({ connected: true, records: [{ id: 'b1', ...record }] });
}

const allow = (...actions: string[]) =>
  hasPermission.mockImplementation((_resource: string, action: string) => actions.includes(action));

describe('RampSyncBadge', () => {
  beforeEach(() => {
    [recordStatus, syncRecord, hasPermission, toastSuccess, toastError].forEach((m) => m.mockReset());
    allow();
  });

  it('links a bill to its page in Ramp, without a sync button for a viewer', async () => {
    answer({ state: 'synced', draft: true, origin: 'stonesuite', url: 'https://demo.ramp.com/bills/1' });
    renderBadge();
    await userEvent.click(await screen.findByRole('button', { name: 'Ramp sync status: Ramp: draft' }));
    expect(recordStatus).toHaveBeenCalledWith('vendor_bill', ['b1']);
    expect(await screen.findByRole('link', { name: /Open in Ramp/ })).toHaveAttribute(
      'href',
      'https://demo.ramp.com/bills/1',
    );
    expect(screen.queryByRole('button', { name: /with Ramp now|to Ramp now/ })).not.toBeInTheDocument();
  });

  it.each([
    ['Ramp is not connected', async () => ({ connected: false, records: [] })],
    [
      'the lookup fails',
      async () => {
        throw new Error('boom');
      },
    ],
  ])('shows nothing when %s', async (_name, lookup) => {
    recordStatus.mockImplementation(lookup);
    renderBadge();
    await vi.waitFor(() => expect(recordStatus).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: BADGE })).not.toBeInTheDocument();
  });

  it('shows what is wrong and links someone who can read integrations to the activity', async () => {
    answer({ state: 'failed', message: 'VB-1 was removed in Ramp' });
    allow('read');
    renderBadge();
    await userEvent.click(await screen.findByRole('button', { name: BADGE }));
    expect(await screen.findByText(/removed in Ramp/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open Ramp activity' })).toHaveAttribute('href', '/config/integrations/ramp');
  });

  it('lets someone who can configure send the bill, then asks where it stands', async () => {
    answer({ state: 'not_synced' });
    allow('configure');
    syncRecord.mockResolvedValue({ action: 'created', rampId: 'd1' });
    renderBadge();
    await userEvent.click(await screen.findByRole('button', { name: 'Ramp sync status: Not in Ramp' }));
    const send = await screen.findByRole('button', { name: 'Send to Ramp now' });
    answer({ state: 'synced', draft: true });
    await userEvent.click(send);
    expect(syncRecord).toHaveBeenCalledWith('vendor_bill', 'b1');
    await vi.waitFor(() => expect(toastSuccess).toHaveBeenCalledWith('Sent to Ramp as a draft.'));
    expect(await screen.findByText('Ramp: draft')).toBeInTheDocument();
  });

  it('says so when syncing fails', async () => {
    answer({ state: 'not_synced' });
    allow('configure');
    syncRecord.mockImplementation(async () => {
      throw new Error('boom');
    });
    renderBadge();
    await userEvent.click(await screen.findByRole('button', { name: BADGE }));
    await userEvent.click(await screen.findByRole('button', { name: 'Send to Ramp now' }));
    await vi.waitFor(() => expect(toastError).toHaveBeenCalled());
  });
});
