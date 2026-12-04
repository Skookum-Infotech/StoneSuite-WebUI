import { describe, expect, it } from 'vitest';
import { AxiosError, type AxiosResponse } from 'axios';
import { saveErrorMessage, VERSION_CONFLICT_MESSAGE } from './versionConflict';

function apiError(status: number, message: string): AxiosError {
  return new AxiosError('failed', undefined, undefined, undefined, { status, data: { message } } as AxiosResponse);
}

describe('saveErrorMessage', () => {
  it.each([
    { err: apiError(409, 'This quote was changed by someone else — reload and try again'), expected: VERSION_CONFLICT_MESSAGE },
    { err: apiError(409, 'That status move is not allowed.'), expected: 'That status move is not allowed.' },
    { err: apiError(400, 'Notes are too long.'), expected: 'Notes are too long.' },
    { err: new Error('Enter an amount greater than zero.'), expected: 'Enter an amount greater than zero.' },
    { err: 'boom', expected: 'Failed to save.' },
  ])('words $expected', ({ err, expected }) => {
    expect(saveErrorMessage(err, 'Failed to save.')).toBe(expected);
  });
});
