import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { SyncRules } from '@/types/integrationRules';
import SyncOptionsPage from './SyncOptionsPage';

const { list, set, canConfigure } = vi.hoisted(() => ({ list: vi.fn(), set: vi.fn(), canConfigure: { value: true } }));
vi.mock('@/services/integrationRulesService', () => ({ integrationRulesService: { list, set } }));
vi.mock('@/services/payLinkSettingService', () => ({
  payLinkSettingService: { get: () => Promise.resolve({ choice: 'both', connected: ['stripe', 'square'] }), set: vi.fn() },
}));
vi.mock('@/hooks/useUserPermissions', () => ({
  useUserPermissions: () => ({ hasPermission: () => canConfigure.value }),
}));
vi.mock('@/hooks/useIntegrationStatuses', () => ({
  useIntegrationStatuses: () => ({ quickbooks: 'connected', hubspot: 'connected', salesforce: 'not-connected' }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const rules: SyncRules = {
  connected: ['quickbooks', 'hubspot'],
  rules: [
    { entity: 'customer', choice: 'auto', effective: 'quickbooks', sources: ['quickbooks', 'hubspot', 'salesforce'] },
    { entity: 'lead', choice: 'auto', effective: 'hubspot', sources: ['hubspot', 'salesforce'] },
  ],
};

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <SyncOptionsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const radio = (title: string, label: string) => screen.getByRole('radio', { name: `${title} can be changed from ${label}` });

describe('SyncOptionsPage', () => {
  beforeEach(() => {
    list.mockReset();
    set.mockReset();
    canConfigure.value = true;
  });

  it('shows a rule for customers and one for leads & prospects', async () => {
    list.mockResolvedValue(rules);
    renderPage();
    const customers = await screen.findByRole('region', { name: 'Customers' });
    expect(within(customers).getByText('Right now that means QuickBooks.')).toBeInTheDocument();
    const leads = screen.getByRole('region', { name: 'Leads & prospects' });
    expect(within(leads).queryByRole('radio', { name: /from QuickBooks/ })).not.toBeInTheDocument();
    expect(radio('Leads & prospects', 'Salesforce')).toBeDisabled();
    expect(radio('Customers', 'Automatic')).toBeChecked();
  });

  it('saves the lead rule on its own', async () => {
    list.mockResolvedValue(rules);
    set.mockResolvedValue({
      ...rules,
      rules: [rules.rules[0], { ...rules.rules[1], choice: 'none', effective: 'none' }],
    });
    renderPage();
    await userEvent.click(await screen.findByRole('radio', { name: 'Leads & prospects can be changed from Only StoneSuite' }));
    await waitFor(() => expect(set).toHaveBeenCalledWith('lead', 'none'));
    await waitFor(() => expect(radio('Leads & prospects', 'Only StoneSuite')).toBeChecked());
    expect(radio('Customers', 'Automatic')).toBeChecked();
  });

  it('is read-only without Integration Configure access', async () => {
    canConfigure.value = false;
    list.mockResolvedValue(rules);
    renderPage();
    expect(await screen.findByRole('radio', { name: 'Customers can be changed from HubSpot' })).toBeDisabled();
  });

  it('maps which app syncs each record, linking rows that have a rule', async () => {
    list.mockResolvedValue(rules);
    renderPage();
    const map = await screen.findByRole('region', { name: 'What syncs where' });
    const vendorBills = within(map).getByRole('rowheader', { name: 'Vendor bills' }).closest('tr');
    expect(vendorBills).not.toBeNull();
    expect(within(vendorBills as HTMLElement).getByText('Two-way')).toBeInTheDocument();
    expect(within(map).getByRole('link', { name: 'Go to the Customers sync rule' })).toHaveAttribute(
      'href',
      '#rule-customer',
    );
  });

  it('says so when the rules cannot load', async () => {
    list.mockRejectedValue(new Error('boom'));
    renderPage();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});
