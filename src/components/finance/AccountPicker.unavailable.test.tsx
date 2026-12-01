import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

vi.mock('@/hooks/useUserPermissions', () => ({ useUserPermissions: vi.fn() }));
vi.mock('@/services/chartOfAccountsService', () => ({
  chartOfAccountsService: { listAccounts: vi.fn(), searchAccounts: vi.fn() },
}));

import { AccountPicker, type AccountRef } from './AccountPicker';
import { chartOfAccountsService } from '@/services/chartOfAccountsService';
import { useUserPermissions } from '@/hooks/useUserPermissions';
import type { Account } from '@/types/chartOfAccounts';

const account = (id: string, code: string, name: string): Account =>
  ({ id, code, name, isActive: true, isPostable: true, isVisible: true }) as Account;

const BUTTON_LABEL = 'Search account';
const REASON = 'Not in QuickBooks';

function renderPicker(onChange = vi.fn()) {
  vi.mocked(useUserPermissions).mockReturnValue({
    grants: [], isLoading: false, activeRoleId: '', isSuperAdmin: false, hasPermission: () => true,
  } as ReturnType<typeof useUserPermissions>);
  vi.mocked(chartOfAccountsService.listAccounts).mockResolvedValue({
    records: [account('a', '4105', 'Maintenance Revenue'), account('b', '4109', 'Sales of Product Income')],
    nextCursor: '',
    hasMore: false,
  });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <AccountPicker
        value={null}
        onChange={onChange}
        options={{ unavailable: (a: AccountRef) => (a.id === 'a' ? REASON : null) }}
      />
    </QueryClientProvider>,
  );
  return onChange;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe('AccountPicker — where the list opens', () => {
  const rect = (top: number, bottom: number) =>
    ({ top, bottom, left: 0, right: 0, width: 0, height: bottom - top, x: 0, y: top, toJSON: () => ({}) }) as DOMRect;

  it('opens below the field when there is room', async () => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(rect(100, 140));
    renderPicker();
    await userEvent.click(screen.getByRole('textbox', { name: BUTTON_LABEL }));
    const list = (await screen.findByRole('button', { name: /Sales of Product Income/ })).parentElement;
    expect(list).not.toHaveClass('bottom-full');
  });

  it('opens above the field near the bottom of the screen, clear of the action bar', async () => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(rect(window.innerHeight - 120, window.innerHeight - 80));
    renderPicker();
    await userEvent.click(screen.getByRole('textbox', { name: BUTTON_LABEL }));
    const list = (await screen.findByRole('button', { name: /Sales of Product Income/ })).parentElement;
    expect(list).toHaveClass('bottom-full');
  });
});

describe('AccountPicker — accounts that cannot be picked', () => {
  it('lists them after the usable ones, greyed out with the reason', async () => {
    renderPicker();
    await userEvent.click(screen.getByRole('textbox', { name: BUTTON_LABEL }));

    const rows = await screen.findAllByRole('button', { name: /^\d{4}/ });
    expect(rows.map((r) => r.textContent)).toEqual([
      '4109Sales of Product Income',
      `4105Maintenance Revenue${REASON}`,
    ]);
    expect(rows[0]).toBeEnabled();
    expect(rows[1]).toBeDisabled();
  });

  it('does not select one when it is clicked', async () => {
    const onChange = renderPicker();
    await userEvent.click(screen.getByRole('textbox', { name: BUTTON_LABEL }));
    await userEvent.click(await screen.findByRole('button', { name: /Maintenance Revenue/ }));
    expect(onChange).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: /Sales of Product Income/ }));
    expect(onChange).toHaveBeenCalledWith({ id: 'b', code: '4109', name: 'Sales of Product Income' });
  });
});
