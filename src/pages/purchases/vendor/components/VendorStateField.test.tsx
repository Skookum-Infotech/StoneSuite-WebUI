import { useState } from 'react';
import { describe, it, expect } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { CrmLookups } from '@/services/lookupService';
import { VendorField } from './VendorFormFields';
import { VendorFormBody } from './VendorFormBody';
import { VENDOR_CONTACT_FIELDS, type VendorFormField } from '@/lib/vendorForm';

const stateField = VENDOR_CONTACT_FIELDS.find((f) => f.key === 'state_id') as VendorFormField;

function renderState(value: string, showError: boolean) {
  render(<VendorField field={stateField} value={value} set={() => {}} showError={showError} />);
  return screen.getByRole('combobox', { name: 'State / Province' });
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

const lookups = {
  countries: [{ id: 1, code: 'US', name: 'United States' }, { id: 2, code: 'CA', name: 'Canada' }],
  states: [{ id: 10, code: 'TX', name: 'Texas', countryId: 1 }, { id: 20, code: 'ON', name: 'Ontario', countryId: 2 }],
} as unknown as CrmLookups;

function Form({ initial }: { initial: Record<string, unknown> }) {
  const [data, setData] = useState(initial);
  const set = (key: string, value: unknown) => setData((d) => ({ ...d, [key]: value }));
  return <VendorFormBody vendorType="Organization" data={data} set={set} lookups={lookups} showErrors={false} />;
}

const combobox = (name: string) => screen.getByRole('combobox', { name });

function open(name: string) {
  fireEvent.click(combobox(name));
}

describe('vendor Country and State / Province', () => {
  it('starts a new vendor on the US and its states', () => {
    render(<Form initial={{}} />);
    expect(combobox('Country')).toHaveTextContent('United States');
    open('State / Province');
    expect(screen.getByRole('option', { name: /Texas/ })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /Ontario/ })).not.toBeInTheDocument();
  });

  it("shows the saved state's country", () => {
    render(<Form initial={{ state_id: '20' }} />);
    expect(combobox('Country')).toHaveTextContent('Canada');
    expect(combobox('State / Province')).toHaveTextContent('Ontario');
  });

  it('drops the state and offers the new list when the country changes', () => {
    render(<Form initial={{ state_id: '10' }} />);
    open('Country');
    fireEvent.click(screen.getByRole('option', { name: /Canada/ }));
    expect(combobox('State / Province')).not.toHaveTextContent('Texas');
    open('State / Province');
    expect(screen.getByRole('option', { name: /Ontario/ })).toBeInTheDocument();
  });
});
