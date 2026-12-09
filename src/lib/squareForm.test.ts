import { describe, expect, it } from 'vitest';
import { squareConnectSchema } from './squareForm';

const TOKEN = 'EAAAl_abcdefghijklmnopqrstuvwxyz0123';
const FIRST = { tokenRequired: true, webhookKeyRequired: false };
const KEY_ONLY = { tokenRequired: false, webhookKeyRequired: true };

describe('squareConnectSchema', () => {
  it.each([
    ['a new token', FIRST, { accessToken: TOKEN, environment: 'sandbox', webhookKey: '' }, true],
    ['no token on a first connect', FIRST, { accessToken: '', environment: 'sandbox', webhookKey: '' }, false],
    ['a token with spaces in it', FIRST, { accessToken: 'not a token at all really', environment: 'sandbox', webhookKey: '' }, false],
    ['a too-short signature key', FIRST, { accessToken: TOKEN, environment: 'sandbox', webhookKey: 'abc' }, false],
    ['a signature key', FIRST, { accessToken: TOKEN, environment: 'sandbox', webhookKey: 'a1b2c3d4e5f6g7h8' }, true],
    ['an unknown environment', FIRST, { accessToken: TOKEN, environment: 'staging', webhookKey: '' }, false],
    ['just the key, saved token kept', KEY_ONLY, { accessToken: '', environment: 'production', webhookKey: 'a1b2c3d4e5f6g7h8' }, true],
    ['key-only form with no key', KEY_ONLY, { accessToken: '', environment: 'production', webhookKey: '' }, false],
  ])('%s', (_name, opts, input, ok) => {
    expect(squareConnectSchema(opts).safeParse(input).success).toBe(ok);
  });
});
