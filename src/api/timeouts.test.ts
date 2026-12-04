// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { AxiosError, type AxiosRequestConfig, type InternalAxiosRequestConfig } from 'axios';
import { apiClient } from './client';
import { notifyClient } from './notifyClient';
import { LOAD_TIMEOUT_MS, REFRESH_TIMEOUT_MS, SAVE_TIMEOUT_MS } from './timeouts';

/** The config a request is really sent with, after the client's interceptors. */
async function sentConfig(client: typeof apiClient, request: AxiosRequestConfig): Promise<InternalAxiosRequestConfig> {
  const response = await client.request({
    ...request,
    adapter: async (config) => ({ data: {}, status: 200, statusText: 'OK', headers: {}, config }),
  });
  return response.config;
}

describe('request time limits', () => {
  const cases: [string, AxiosRequestConfig, number][] = [
    ['a page load', { url: '/tenant/quotes/1' }, LOAD_TIMEOUT_MS],
    ['a list, loaded with POST', { method: 'post', url: '/tenant/quotes/search' }, LOAD_TIMEOUT_MS],
    ['a save', { method: 'post', url: '/tenant/quotes' }, SAVE_TIMEOUT_MS],
    ['an edit', { method: 'patch', url: '/tenant/quotes/1' }, SAVE_TIMEOUT_MS],
    ['a delete', { method: 'delete', url: '/tenant/quotes/1' }, SAVE_TIMEOUT_MS],
    ['a report', { url: '/tenant/reports/sales/trend' }, SAVE_TIMEOUT_MS],
    ['the reorder page', { url: '/tenant/replenishment' }, SAVE_TIMEOUT_MS],
    ['a PDF or CSV download', { url: '/tenant/records/1/document/pdf', responseType: 'blob' }, SAVE_TIMEOUT_MS],
    ['an AI request', { method: 'post', url: '/tenant/reports/custom/interpret' }, SAVE_TIMEOUT_MS],
    ['a session refresh', { method: 'post', url: '/auth/refresh' }, REFRESH_TIMEOUT_MS],
    ['a portal session refresh', { method: 'post', url: '/portal/auth/refresh' }, REFRESH_TIMEOUT_MS],
    ["the caller's own limit", { url: '/tenant/quotes/1', timeout: 5 }, 5],
  ];
  it.each(cases)('%s', async (_name, request, expected) => {
    expect((await sentConfig(apiClient, request)).timeout).toBe(expected);
  });

  it('a save outlasts the server, which stops at 120s', () => {
    expect(SAVE_TIMEOUT_MS).toBeGreaterThan(120_000);
  });

  it('covers the notification service', async () => {
    expect((await sentConfig(notifyClient, { url: '/api/notifications' })).timeout).toBe(LOAD_TIMEOUT_MS);
  });

  it('tells the user what to do when a request stalls', async () => {
    const stall = async (config: InternalAxiosRequestConfig) => {
      throw new AxiosError(config.timeoutErrorMessage, AxiosError.ECONNABORTED, config);
    };
    await expect(apiClient.get('/tenant/quotes/1', { adapter: stall })).rejects.toThrow('Please try again');
    await expect(apiClient.post('/tenant/quotes', {}, { adapter: stall })).rejects.toThrow('Check whether your change was saved');
  });
});
