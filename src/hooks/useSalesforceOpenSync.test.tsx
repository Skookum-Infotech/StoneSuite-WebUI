import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { useSalesforceOpenSync } from './useSalesforceOpenSync';

const { pull } = vi.hoisted(() => ({ pull: vi.fn() }));
vi.mock('@/services/salesforceService', () => ({ salesforceService: { pull } }));

const loadRecords = vi.fn();

function setup() {
  const qc = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
  const open = () =>
    renderHook(
      () => {
        useSalesforceOpenSync('lead');
        useQuery({ queryKey: ['crm-records', 'lead'], queryFn: loadRecords, staleTime: Infinity });
      },
      { wrapper },
    );
  return { qc, open };
}

const settled = (qc: QueryClient) => waitFor(() => expect(qc.isFetching()).toBe(0));

describe('useSalesforceOpenSync', () => {
  beforeEach(() => {
    pull.mockReset();
    loadRecords.mockReset().mockResolvedValue([]);
  });

  it('loads the records again when something came in from Salesforce', async () => {
    pull.mockResolvedValue(true);
    const { qc, open } = setup();
    open();
    await waitFor(() => expect(loadRecords).toHaveBeenCalledTimes(2));
    await settled(qc);
    expect(pull).toHaveBeenCalledExactlyOnceWith('lead');
  });

  it('does not settle for a first load that began before the change came in', async () => {
    pull.mockResolvedValue(true);
    loadRecords.mockReset().mockReturnValueOnce(new Promise(() => {})).mockResolvedValue(['fresh']);
    const { qc, open } = setup();
    open();
    await waitFor(() => expect(qc.getQueryData(['crm-records', 'lead'])).toEqual(['fresh']));
  });

  it.each([
    ['nothing changed', async () => false],
    [
      'the look fails',
      async () => {
        throw new Error('boom');
      },
    ],
  ])('leaves the records alone when %s', async (_name, answer) => {
    pull.mockImplementation(answer);
    const { qc, open } = setup();
    open();
    await settled(qc);
    expect(pull).toHaveBeenCalledTimes(1);
    expect(loadRecords).toHaveBeenCalledTimes(1);
  });

  it('does not ask again when the page is reopened shortly after', async () => {
    pull.mockResolvedValue(false);
    const { qc, open } = setup();
    open().unmount();
    await settled(qc);
    open();
    await settled(qc);
    expect(pull).toHaveBeenCalledTimes(1);
  });
});
