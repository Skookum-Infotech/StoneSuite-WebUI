import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const { matchedAccounts } = vi.hoisted(() => ({ matchedAccounts: vi.fn() }));
vi.mock('@/services/quickbooksService', () => ({ quickbooksService: { matchedAccounts } }));
vi.mock('@/hooks/useUserPermissions', () => ({ useUserPermissions: vi.fn() }));
vi.mock('@/services/chartOfAccountsService', () => ({
  chartOfAccountsService: { listAccounts: vi.fn(), searchAccounts: vi.fn() },
}));

import { ItemAccountsSection } from './ItemAccountsSection';
import { chartOfAccountsService } from '@/services/chartOfAccountsService';
import { useUserPermissions } from '@/hooks/useUserPermissions';
import type { Account } from '@/types/chartOfAccounts';

const account = (id: string, code: string, name: string): Account =>
  ({ id, code, name, isActive: true, isPostable: true, isVisible: true }) as Account;

function renderSection(data: Record<string, unknown> = {}) {
  vi.mocked(useUserPermissions).mockReturnValue({
    grants: [], isLoading: false, activeRoleId: '', isSuperAdmin: false, hasPermission: () => true,
  } as ReturnType<typeof useUserPermissions>);
  const accounts = [account('a', '4105', 'Maintenance Revenue'), account('b', '4109', 'Sales of Product Income')];
  vi.mocked(chartOfAccountsService.listAccounts).mockResolvedValue({ records: accounts, nextCursor: '', hasMore: false });
  vi.mocked(chartOfAccountsService.searchAccounts).mockResolvedValue({ records: accounts, nextCursor: '', hasMore: false });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <ItemAccountsSection data={data} set={vi.fn()} />
    </QueryClientProvider>,
  );
}

beforeEach(() => vi.clearAllMocks());

describe('ItemAccountsSection with QuickBooks connected', () => {
  it('will not let an income account QuickBooks lacks be picked', async () => {
    matchedAccounts.mockResolvedValue({ connected: true, accountIds: ['b'] });
    renderSection();
    await vi.waitFor(() => expect(matchedAccounts).toHaveBeenCalled());
    await userEvent.click(screen.getByRole('textbox', { name: 'Search income account' }));
    expect(await screen.findByRole('button', { name: /Maintenance Revenue/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Sales of Product Income/ })).toBeEnabled();
  });

  it('does not restrict the asset account, which is not sent to QuickBooks', async () => {
    matchedAccounts.mockResolvedValue({ connected: true, accountIds: ['b'] });
    renderSection();
    await vi.waitFor(() => expect(matchedAccounts).toHaveBeenCalled());
    await userEvent.click(screen.getByRole('textbox', { name: 'Search asset account' }));
    expect(await screen.findByRole('button', { name: /Maintenance Revenue/ })).toBeEnabled();
  });

  it('warns about an account the item already has that QuickBooks lacks', async () => {
    matchedAccounts.mockResolvedValue({ connected: true, accountIds: ['b'] });
    renderSection({ income_account: { id: 'a', code: '4105', name: 'Maintenance Revenue' } });
    expect(await screen.findByRole('alert')).toHaveTextContent('Maintenance Revenue is not in QuickBooks');
  });

  it('is quiet when the item account is in QuickBooks', async () => {
    matchedAccounts.mockResolvedValue({ connected: true, accountIds: ['a', 'b'] });
    renderSection({ income_account: { id: 'a', code: '4105', name: 'Maintenance Revenue' } });
    await vi.waitFor(() => expect(matchedAccounts).toHaveBeenCalled());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('ItemAccountsSection without QuickBooks', () => {
  it('offers every account when QuickBooks is not connected', async () => {
    matchedAccounts.mockResolvedValue({ connected: false, accountIds: [] });
    renderSection();
    await vi.waitFor(() => expect(matchedAccounts).toHaveBeenCalled());
    await userEvent.click(screen.getByRole('textbox', { name: 'Search income account' }));
    expect(await screen.findByRole('button', { name: /Maintenance Revenue/ })).toBeEnabled();
  });

  it('offers every account when the lookup fails, rather than blocking the form', async () => {
    matchedAccounts.mockRejectedValue(new Error('boom'));
    renderSection();
    await vi.waitFor(() => expect(matchedAccounts).toHaveBeenCalled());
    await userEvent.click(screen.getByRole('textbox', { name: 'Search income account' }));
    expect(await screen.findByRole('button', { name: /Maintenance Revenue/ })).toBeEnabled();
  });
});
