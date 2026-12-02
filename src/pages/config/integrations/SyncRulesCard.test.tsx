import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { SyncRules } from '@/types/integrationRules';
import { SyncRulesCard } from './SyncRulesCard';

const { list, set } = vi.hoisted(() => ({ list: vi.fn(), set: vi.fn() }));
vi.mock('@/services/integrationRulesService', () => ({ integrationRulesService: { list, set } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const both: SyncRules = {
  connected: ['quickbooks', 'hubspot'],
  rules: [{ entity: 'customer', choice: 'auto', effective: 'quickbooks' }],
};

function renderCard(canConfigure = true) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <SyncRulesCard canConfigure={canConfigure} />
    </QueryClientProvider>,
  );
}

const radio = (label: string) => screen.getByRole('radio', { name: `Customers can be changed from ${label}` });

describe('SyncRulesCard', () => {
  beforeEach(() => {
    list.mockReset();
    set.mockReset();
  });

  it('shows Automatic and what it means right now', async () => {
    list.mockResolvedValue(both);
    renderCard();
    expect(await screen.findByText('Right now that means QuickBooks.')).toBeInTheDocument();
    expect(radio('Automatic')).toBeChecked();
  });

  it('saves HubSpot as the customer source', async () => {
    list.mockResolvedValue(both);
    set.mockResolvedValue({ ...both, rules: [{ entity: 'customer', choice: 'hubspot', effective: 'hubspot' }] });
    renderCard();
    await userEvent.click(await screen.findByRole('radio', { name: /from HubSpot/ }));
    await waitFor(() => expect(set).toHaveBeenCalledWith('customer', 'hubspot'));
    await waitFor(() => expect(radio('HubSpot')).toBeChecked());
  });

  it('cannot pick an integration that is not connected', async () => {
    list.mockResolvedValue({ ...both, connected: ['hubspot'], rules: [{ ...both.rules[0], effective: 'hubspot' }] });
    renderCard();
    expect(await screen.findByRole('radio', { name: /from QuickBooks/ })).toBeDisabled();
    expect(radio('HubSpot')).toBeEnabled();
  });

  it('is hidden while nothing is connected', async () => {
    list.mockResolvedValue({ connected: [], rules: [{ entity: 'customer', choice: 'auto', effective: 'none' }] });
    const { container } = renderCard();
    await waitFor(() => expect(list).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });

  it('is read-only without Integration Configure access', async () => {
    list.mockResolvedValue(both);
    renderCard(false);
    expect(await screen.findByRole('radio', { name: /from HubSpot/ })).toBeDisabled();
  });
});
