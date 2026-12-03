import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { HubSpotRecordStatus } from '@/types/hubspot';
import { HubSpotSyncBadge } from './HubSpotSyncBadge';

const { recordStatus, syncRecord, hasPermission, toastSuccess, toastError } = vi.hoisted(() => ({
  recordStatus: vi.fn(),
  syncRecord: vi.fn(),
  hasPermission: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));
vi.mock('@/services/hubspotService', () => ({ hubspotService: { recordStatus, syncRecord } }));
vi.mock('@/hooks/useUserPermissions', () => ({ useUserPermissions: () => ({ hasPermission }) }));
vi.mock('sonner', () => ({ toast: { success: toastSuccess, error: toastError } }));

const BADGE = /HubSpot sync status/;
const SEND = { name: 'Send this record to HubSpot now' };

function renderBadge() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <HubSpotSyncBadge entityType="lead" recordId="r1" />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function answer(record: Omit<HubSpotRecordStatus, 'id'>) {
  recordStatus.mockResolvedValue({ connected: true, hubId: 33, records: [{ id: 'r1', ...record }] });
}

const allow = (...actions: string[]) =>
  hasPermission.mockImplementation((_resource: string, action: string) => actions.includes(action));

describe('HubSpotSyncBadge', () => {
  beforeEach(() => {
    [recordStatus, syncRecord, hasPermission, toastSuccess, toastError].forEach((m) => m.mockReset());
    allow();
  });

  it('shows how long ago the record synced, and links to its contact', async () => {
    answer({ state: 'synced', contactId: '7', lastSyncedAt: new Date(Date.now() - 5 * 60_000).toISOString() });
    renderBadge();
    await userEvent.click(await screen.findByRole('button', { name: 'HubSpot sync status: HubSpot: synced 5m ago' }));
    expect(recordStatus).toHaveBeenCalledWith('lead', ['r1']);
    expect(await screen.findByRole('link', { name: /Open this contact in HubSpot/ })).toHaveAttribute(
      'href',
      'https://app.hubspot.com/contacts/33/record/0-1/7',
    );
    expect(screen.queryByRole('button', SEND)).not.toBeInTheDocument();
  });

  it('shows nothing while HubSpot is not connected', async () => {
    recordStatus.mockResolvedValue({ connected: false, records: [] });
    renderBadge();
    await vi.waitFor(() => expect(recordStatus).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: BADGE })).not.toBeInTheDocument();
  });

  it('shows nothing when the lookup fails, instead of an error', async () => {
    recordStatus.mockImplementation(async () => {
      throw new Error('boom');
    });
    renderBadge();
    await vi.waitFor(() => expect(recordStatus).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: BADGE })).not.toBeInTheDocument();
  });

  it('explains a failure and links someone who can read integrations to the activity', async () => {
    answer({ state: 'failed', message: 'Lead L-1: contact: invalid email' });
    allow('read');
    renderBadge();
    await userEvent.click(await screen.findByRole('button', { name: BADGE }));
    expect(await screen.findByText(/invalid email/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open HubSpot activity' })).toHaveAttribute(
      'href',
      '/config/integrations/hubspot',
    );
    expect(screen.queryByRole('button', SEND)).not.toBeInTheDocument();
  });

  it('lets someone who can configure send the record, then asks where it stands', async () => {
    answer({ state: 'not_synced' });
    allow('configure');
    syncRecord.mockResolvedValue({ action: 'created', contactId: '7', stage: 'Lead' });
    renderBadge();
    await userEvent.click(await screen.findByRole('button', { name: 'HubSpot sync status: Not in HubSpot' }));
    const send = await screen.findByRole('button', SEND);
    answer({ state: 'synced', contactId: '7' });
    await userEvent.click(send);
    expect(syncRecord).toHaveBeenCalledWith('r1');
    await vi.waitFor(() => expect(toastSuccess).toHaveBeenCalledWith('Sent to HubSpot as a lead. Contact created.'));
    expect(await screen.findByText('HubSpot: synced')).toBeInTheDocument();
  });

  it('says when newer HubSpot details were taken first', async () => {
    answer({ state: 'synced', contactId: '7' });
    allow('configure');
    syncRecord.mockResolvedValue({ action: 'updated', contactId: '7', stage: 'Lead', received: 1 });
    renderBadge();
    await userEvent.click(await screen.findByRole('button', { name: BADGE }));
    await userEvent.click(await screen.findByRole('button', SEND));
    await vi.waitFor(() =>
      expect(toastSuccess).toHaveBeenCalledWith(expect.stringContaining('Newer details from HubSpot were added here first.')),
    );
  });

  it('says so when sending fails', async () => {
    answer({ state: 'not_synced' });
    allow('configure');
    syncRecord.mockImplementation(async () => {
      throw new Error('boom');
    });
    renderBadge();
    await userEvent.click(await screen.findByRole('button', { name: BADGE }));
    await userEvent.click(await screen.findByRole('button', SEND));
    await vi.waitFor(() => expect(toastError).toHaveBeenCalled());
  });
});
