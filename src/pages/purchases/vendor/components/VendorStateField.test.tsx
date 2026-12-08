import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { VendorField } from './VendorFormFields';
import { VENDOR_CONTACT_FIELDS, type VendorFormField } from '@/lib/vendorForm';

const stateField = VENDOR_CONTACT_FIELDS.find((f) => f.key === 'state_id') as VendorFormField;

function renderState(value: string, showError: boolean) {
  render(<VendorField field={stateField} value={value} set={() => {}} showError={showError} />);
  return screen.getByRole('combobox', { name: 'State (US)' });
}

describe('vendor State field', () => {
  it('is marked required', () => {
    expect(renderState('', false)).toHaveAttribute('aria-required', 'true');
  });

  it.each([
    ['empty after a save attempt', '', true, 'true'],
    ['empty before a save attempt', '', false, 'false'],
    ['chosen', '10', true, 'false'],
  ])('%s', (_name, value, showError, invalid) => {
    expect(renderState(value, showError)).toHaveAttribute('aria-invalid', invalid);
  });
});
