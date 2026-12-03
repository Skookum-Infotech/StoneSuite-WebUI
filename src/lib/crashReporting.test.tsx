// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { createTransport, flush, getClient, type ErrorEvent } from '@sentry/react';
import RouteErrorPage from '@/pages/common/RouteErrorPage';
import { removeSecrets, startCrashReporting } from './crashReporting';

const DSN = 'https://public@sentry.example.com/1';

/** Starts the real SDK with a transport that keeps what would have been sent. */
function startWithCapturedEvents(): string[] {
  const sent: string[] = [];
  startCrashReporting(DSN, {
    transport: (options) =>
      createTransport(options, async (request) => {
        sent.push(String(request.body));
        return { statusCode: 200 };
      }),
  });
  return sent;
}

/** Opens a page whose rendering throws `error`. */
function crash(error: unknown) {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  function Boom(): never {
    throw error;
  }
  const router = createMemoryRouter([{ path: '/', element: <Boom />, errorElement: <RouteErrorPage /> }]);
  return render(<RouterProvider router={router} />);
}

function eventIn(envelope: string): ErrorEvent {
  return JSON.parse(envelope.split('\n')[2]) as ErrorEvent;
}

describe('crash reporting', () => {
  afterEach(async () => {
    vi.restoreAllMocks();
    await getClient()?.close();
    window.history.replaceState(null, '', '/');
  });

  it('reports a crashed page once, under the reference the user sees', async () => {
    const sent = startWithCapturedEvents();
    crash(new Error('kaboom'));
    const shown = (await screen.findByText(/^Ref:/)).textContent?.replace('Ref: ', '');
    await flush();

    expect(sent).toHaveLength(1);
    const event = eventIn(sent[0]);
    expect(event.exception?.values?.[0].value).toBe('kaboom');
    expect(event.tags?.reference).toBe(shown);
  });

  it('sends no token, email address or page address', async () => {
    window.history.replaceState(null, '', '/accept-invite?token=secret-token');
    const sent = startWithCapturedEvents();
    crash(new Error('GET https://x.example/api/auth/reset-password/secret-token?a=secret-token failed for jo@customer.com'));
    await screen.findByText(/^Ref:/);
    await flush();

    expect(sent).toHaveLength(1);
    expect(sent[0]).not.toContain('secret-token');
    expect(sent[0]).not.toContain('jo@customer.com');
    const event = eventIn(sent[0]);
    expect(event.request).toBeUndefined();
    expect(event.breadcrumbs).toBeUndefined();
    expect(event.user).toBeUndefined();
  });

  it('does not report a page that was not found', async () => {
    const sent = startWithCapturedEvents();
    crash({ status: 404, statusText: 'Not Found', internal: true, data: '' }); // a router "not found" response
    await screen.findByRole('heading', { name: "We couldn't find that page" });
    await flush();
    expect(sent).toHaveLength(0);
  });

  it('does nothing without a DSN', () => {
    const before = getClient();
    startCrashReporting('');
    expect(getClient()).toBe(before);
  });
});

describe('removeSecrets', () => {
  it.each([
    ['/accept-invite?token=abc', '/accept-invite'],
    ['https://a.example/x#token=abc', 'https://a.example/x'],
    ['/api/portal/auth/invite/abc', '/api/portal/auth/invite/[removed]'],
    ['/api/onboarding/user-invite/abc failed', '/api/onboarding/user-invite/[removed] failed'],
    ["Cannot read properties of undefined (reading 'name')", "Cannot read properties of undefined (reading 'name')"],
    ['Cannot read private member #x', 'Cannot read private member #x'],
  ])('%s', (text, expected) => {
    expect(removeSecrets(text)).toBe(expected);
  });
});
