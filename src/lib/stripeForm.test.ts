import { describe, expect, it } from 'vitest';
import { stripeKeyMode, stripeKeysSchema } from './stripeForm';

describe('stripeKeyMode', () => {
  it.each([
    ['sk_test_abc123', 'test'],
    ['rk_test_abc123', 'test'],
    ['sk_live_abc123', 'live'],
    ['  rk_live_abc123  ', 'live'],
    ['pk_test_abc123', null],
    ['sk_test_', null],
    ['', null],
  ])('reads %j as %s', (key, mode) => {
    expect(stripeKeyMode(key)).toBe(mode);
  });
});

describe('stripeKeysSchema', () => {
  const issues = (secretOnly: boolean, secretKey: string, webhookSecret: string) => {
    const result = stripeKeysSchema(secretOnly).safeParse({ secretKey, webhookSecret });
    return result.success ? [] : result.error.issues.map((i) => String(i.path[0]));
  };

  it.each([
    ['a key alone connects', false, 'rk_test_abc', '', []],
    ['a key and signing secret', false, 'sk_test_abc', 'whsec_abc', []],
    ['connecting or replacing needs a key', false, '', 'whsec_abc', ['secretKey']],
    ['a publishable key is refused', false, 'pk_test_abc', '', ['secretKey']],
    ['a signing secret has its own prefix', false, 'sk_test_abc', 'abc', ['webhookSecret']],
    ['the signing secret may change alone', true, '', 'whsec_abc', []],
    ['changing the signing secret needs one', true, '', '', ['webhookSecret']],
  ])('%s', (_name, secretOnly, secretKey, webhookSecret, expected) => {
    expect(issues(secretOnly, secretKey, webhookSecret)).toEqual(expected);
  });
});
