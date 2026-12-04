import {
  captureException,
  dedupeIntegration,
  globalHandlersIntegration,
  init,
  linkedErrorsIntegration,
  type BrowserOptions,
  type ErrorEvent,
} from '@sentry/react';
import { isRouteErrorResponse } from 'react-router-dom';

// API paths that carry a one-time token as their next segment.
const TOKEN_PATH = /\/(reset-password|set-password|apply|invite|user-invite)\/[^/\s"'?#]+/g;
// The query string or fragment of any URL or path.
const URL_QUERY = /([^\s"'?#]*\/[^\s"'?#]*)[?#][^\s"']*/g;
const EMAIL = /[^\s@"'<>()]+@[^\s@"'<>()]+\.[a-z]{2,}/gi;

/** Removes tokens and email addresses from text that is about to leave the browser. */
export function removeSecrets(text: string): string {
  return text.replace(URL_QUERY, '$1').replace(TOKEN_PATH, '/$1/[removed]').replace(EMAIL, '[email]');
}

function scrubEvent(event: ErrorEvent): ErrorEvent {
  if (event.message) event.message = removeSecrets(event.message);
  for (const exception of event.exception?.values ?? []) {
    if (exception.value) exception.value = removeSecrets(exception.value);
    for (const frame of exception.stacktrace?.frames ?? []) {
      // For inline code the "file" is the page URL itself.
      if (frame.filename) frame.filename = frame.filename.replace(URL_QUERY, '$1');
      if (frame.abs_path) frame.abs_path = frame.abs_path.replace(URL_QUERY, '$1');
    }
  }
  return event;
}

/**
 * Starts crash reporting when the build was given a Sentry DSN; without one
 * every function here does nothing. Sentry's default integrations are replaced
 * because they also send clicked elements, console output, request URLs and the
 * page address, any of which can hold customer data or a token.
 */
export function startCrashReporting(
  dsn: string | undefined = import.meta.env.VITE_SENTRY_DSN as string | undefined,
  overrides: Pick<BrowserOptions, 'transport'> = {},
): void {
  if (!dsn) return;
  init({
    dsn,
    environment: window.location.hostname,
    defaultIntegrations: false,
    integrations: [
      // Uncaught errors only: a failed request is a rejection, not a crash.
      globalHandlersIntegration({ onerror: true, onunhandledrejection: false }),
      linkedErrorsIntegration(),
      dedupeIntegration(),
    ],
    dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false },
    beforeSend: scrubEvent,
    ...overrides,
  });
}

/** Reports a crashed page under the reference the user is shown, so support can
 *  find it in Sentry by searching for `reference:"<the reference>"`. */
export function reportCrash(error: unknown, reference: string): void {
  const reported = isRouteErrorResponse(error) ? new Error(`Route error ${error.status} ${error.statusText}`) : error;
  captureException(reported, { tags: { reference } });
}
