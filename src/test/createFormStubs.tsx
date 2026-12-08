// Stand-ins for the create pages' form bodies and pickers: just enough to make
// a form saveable ("Fill") and then to change what it would send ("Edit").

type Ref = { id: string; name: string };

const FIRST_PARTY: Ref = { id: 'party-1', name: 'Acme Stone' };
const SECOND_PARTY: Ref = { id: 'party-2', name: 'Birch Granite' };

function Controls({ onFill, onEdit }: { onFill: () => void; onEdit: () => void }) {
  return (
    <>
      <button type="button" onClick={onFill}>Fill form</button>
      <button type="button" onClick={onEdit}>Edit form</button>
    </>
  );
}

/** Sales and purchasing bodies that take `setCustomer` or `setVendor`. */
export function PartyBody(props: { setCustomer?: (r: Ref) => void; setVendor?: (r: Ref) => void }) {
  const pick = props.setCustomer ?? props.setVendor;
  return <Controls onFill={() => pick?.(FIRST_PARTY)} onEdit={() => pick?.(SECOND_PARTY)} />;
}

/** A sales order also needs an install date before it will save. */
export function SalesOrderBody({ setCustomer, set }: {
  setCustomer: (r: Ref) => void;
  set: (key: string, value: unknown) => void;
}) {
  return (
    <Controls
      onFill={() => { setCustomer(FIRST_PARTY); set('scheduled_install_date', '2099-01-05'); }}
      onEdit={() => setCustomer(SECOND_PARTY)}
    />
  );
}

/** Vendor payment / credit bodies, which take the vendor as an object. */
export function VendorObjectBody({ vendor }: { vendor: { onChange: (r: Ref) => void } }) {
  return <Controls onFill={() => vendor.onChange(FIRST_PARTY)} onEdit={() => vendor.onChange(SECOND_PARTY)} />;
}

export function CustomerPickerStub({ onChange }: { onChange: (r: Ref) => void }) {
  return <Controls onFill={() => onChange(FIRST_PARTY)} onEdit={() => onChange(SECOND_PARTY)} />;
}

export function CreditMemoBody({ setCustomer, set }: {
  setCustomer: (r: Ref) => void;
  set: (key: string, value: unknown) => void;
}) {
  return (
    <Controls
      onFill={() => { setCustomer(FIRST_PARTY); set('amount', '10'); }}
      onEdit={() => set('amount', '20')}
    />
  );
}

/** Expense and item receipt, which have no party to pick. */
export function CustomFieldBody({ setCustomField, setLineItems, setLines }: {
  setCustomField: (key: string, value: unknown) => void;
  setLineItems?: (lines: never[]) => void;
  setLines?: (lines: never[]) => void;
}) {
  return (
    <Controls
      onFill={() => { setLineItems?.([]); setLines?.([]); }}
      onEdit={() => setCustomField('note', 'changed')}
    />
  );
}

function stockLine(qty: string) {
  return { key: 'l1', item: { id: 'item-1' }, reasonId: '1', qty, qtyDelta: qty, notes: '' };
}

export function StockLinesStub({ onChange }: { onChange: (lines: unknown[]) => void }) {
  return <Controls onFill={() => onChange([stockLine('1')])} onEdit={() => onChange([stockLine('2')])} />;
}

export function EmployeeBody({ onChange }: { onChange: (v: Record<string, string>) => void }) {
  const employee = {
    firstName: 'Sam', lastName: 'Rivera', email: 'sam@example.com',
    phone: '', jobTitle: '', department: '', address: '',
  };
  return <Controls onFill={() => onChange(employee)} onEdit={() => onChange({ ...employee, firstName: 'Alex' })} />;
}
