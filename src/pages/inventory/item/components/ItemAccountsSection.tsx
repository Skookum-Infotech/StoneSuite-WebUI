import { ModernSection, ModernFieldShell } from '@/components/crm/FormPrimitives';
import { AccountPicker, type AccountRef } from '@/components/finance/AccountPicker';
import { ASSET_CATEGORY_CODES, EXPENSE_CATEGORY_CODES, INCOME_CATEGORY_CODES } from '@/lib/itemAccountCategories';

interface ItemAccountsSectionProps {
  data: Record<string, unknown>;
  set: (key: string, value: unknown) => void;
}

const SLOTS: {
  key: string;
  label: string;
  hint: string;
  categoryCodes: number[];
}[] = [
  {
    key: 'income_account',
    label: 'Income Account',
    hint: 'Where sales of this item are booked (QuickBooks needs one to create the item).',
    categoryCodes: INCOME_CATEGORY_CODES,
  },
  {
    key: 'expense_account',
    label: 'Expense Account',
    hint: 'Where purchases and the cost of this item are booked.',
    categoryCodes: EXPENSE_CATEGORY_CODES,
  },
  {
    key: 'asset_account',
    label: 'Asset Account',
    hint: 'Where the stock on hand is carried. Kept here; not sent to QuickBooks.',
    categoryCodes: ASSET_CATEGORY_CODES,
  },
];

/** The three chart-of-accounts accounts an item is booked to. All are optional. */
export function ItemAccountsSection({ data, set }: ItemAccountsSectionProps) {
  return (
    <ModernSection title="Accounting" index={2}>
      <div className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
        {SLOTS.map((slot) => (
          <ModernFieldShell key={slot.key} label={slot.label}>
            <AccountPicker
              value={(data[slot.key] as AccountRef | null | undefined) ?? null}
              onChange={(account) => set(slot.key, account)}
              options={{
                categoryCodes: slot.categoryCodes,
                ariaLabel: `Search ${slot.label.toLowerCase()}`,
                placeholder: 'Search by code or name…',
              }}
            />
            <p className="mt-1 text-2xs text-stone-500">{slot.hint}</p>
          </ModernFieldShell>
        ))}
      </div>
    </ModernSection>
  );
}
