import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { SalesforceRecordStatus } from '@/types/salesforce';
import { SalesforceSyncBadge } from './SalesforceSyncBadge';

const { recordStatus, syncRecord, hasPermission, toastSuccess, toastError } = vi.hoisted(() => ({
  recordStatus: vi.fn(),
  syncRecord: vi.fn(),
  hasPermission: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));
vi.mock('@/services/salesforceService', () => ({ salesforceService: { recordStatus, syncRecord } }));
vi.mock('@/hooks/useUserPermissions', () => ({ useUserPermissions: () => ({ hasPermission }) }));
vi.mock('sonner', () => ({ toast: { success: toastSuccess, error: toastError } }));

const BADGE = /Salesforce sync status/;
const SEND = { name: 'Send this record to Salesforce now' };
const ORG = 'https://x.my.salesforce.com';

function renderBadge() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <SalesforceSyncBadge entityType="prospect" recordId="r1" />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function answer(record: Omit<SalesforceRecordStatus, 'id'>) {
  recordStatus.mockResolvedValue({ connected: true, instanceUrl: ORG, records: [{ id: 'r1', ...record }] });
}

const allow = (...actions: string[]) =>
  hasPermission.mockImplementation((_resource: string, action: string) => actions.includes(action));

describe('SalesforceSyncBadge', () => {
  beforeEach(() => {
    [recordStatus, syncRecord, hasPermission, toastSuccess, toastError].forEach((m) => m.mockReset());
    allow();
  });

  it('links a converted record to its account and contact, without a Send button for a viewer', async () => {
    answer({ state: 'synced', accountId: '0011', contactId: '0031' });
    renderBadge();
    await userEvent.click(await screen.findByRole('button', { name: 'Salesforce sync status: Salesforce: synced' }));
    expect(recordStatus).toHaveBeenCalledWith('prospect', ['r1']);
    expect(await screen.findByRole('link', { name: /Open this account/ })).toHaveAttribute(
      'href',
      `${ORG}/lightning/r/Account/0011/view`,
    );
    expect(screen.getByRole('link', { name: /Open this contact/ })).toHaveAttribute(
      'href',
      `${ORG}/lightning/r/Contact/0031/view`,
    );
    expect(screen.queryByRole('button', SEND)).not.toBeInTheDocument();
  });

  it.each([
    ['Salesforce is not connected', async () => ({ connected: false, records: [] })],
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

  it('explains a failure and links someone who can read integrations to the activity', async () => {
    answer({ state: 'failed', message: 'Lead L-1: invalid email' });
    allow('read');
    renderBadge();
    await userEvent.click(await screen.findByRole('button', { name: BADGE }));
    expect(await screen.findByText(/invalid email/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open Salesforce activity' })).toHaveAttribute(
      'href',
      '/config/integrations/salesforce',
    );
  });

  it('lets someone who can configure send the record, then asks where it stands', async () => {
    answer({ state: 'not_synced' });
    allow('configure');
    syncRecord.mockResolvedValue({ action: 'created', sfId: '0031', stage: 'Prospect', received: false });
    renderBadge();
    await userEvent.click(await screen.findByRole('button', { name: 'Salesforce sync status: Not in Salesforce' }));
    const send = await screen.findByRole('button', SEND);
    answer({ state: 'synced', accountId: '0011', contactId: '0031' });
    await userEvent.click(send);
    expect(syncRecord).toHaveBeenCalledWith('r1');
    await vi.waitFor(() => expect(toastSuccess).toHaveBeenCalledWith('Added to Salesforce as a prospect.'));
    expect(await screen.findByText('Salesforce: synced')).toBeInTheDocument();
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
