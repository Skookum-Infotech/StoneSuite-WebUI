import { ModernSection, ModernFieldShell } from '@/components/crm/FormPrimitives';
import { AccountPicker, type AccountRef } from '@/components/finance/AccountPicker';
import { useQuickBooksMatchedAccounts } from '@/hooks/useQuickBooksMatchedAccounts';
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
  /** True for the accounts that travel to QuickBooks with the item. */
  sentToQuickBooks: boolean;
}[] = [
  {
    key: 'income_account',
    label: 'Income Account',
    hint: 'Where sales of this item are booked (QuickBooks needs one to create the item).',
    categoryCodes: INCOME_CATEGORY_CODES,
    sentToQuickBooks: true,
  },
  {
    key: 'expense_account',
    label: 'Expense Account',
    hint: 'Where purchases and the cost of this item are booked.',
    categoryCodes: EXPENSE_CATEGORY_CODES,
    sentToQuickBooks: true,
  },
  {
    key: 'asset_account',
    label: 'Asset Account',
    hint: 'Where the stock on hand is carried. Kept here; not sent to QuickBooks.',
    categoryCodes: ASSET_CATEGORY_CODES,
    sentToQuickBooks: false,
  },
];

const NOT_IN_QUICKBOOKS = 'Not in QuickBooks';

/**
 * The three chart-of-accounts accounts an item is booked to. All are optional. While
 * QuickBooks is connected, the income and expense accounts can only be picked from the
 * ones QuickBooks has a counterpart for: an item with any other account is never sent
 * (see the QuickBooks sync), so offering it would only set up a failure.
 */
export function ItemAccountsSection({ data, set }: ItemAccountsSectionProps) {
  const { data: matched } = useQuickBooksMatchedAccounts();
  // matched is a Set only while QuickBooks is connected and the lookup worked.
  const matchedAny = matched instanceof Set;
  const missingFromQuickBooks = (account: AccountRef | null | undefined): boolean =>
    matched instanceof Set && Boolean(account) && !matched.has((account as AccountRef).id);

  return (
    <ModernSection title="Accounting" index={2}>
      <div className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
        {SLOTS.map((slot) => {
          const value = (data[slot.key] as AccountRef | null | undefined) ?? null;
          const restricted = slot.sentToQuickBooks && matchedAny;
          return (
            <ModernFieldShell key={slot.key} label={slot.label}>
              <AccountPicker
                value={value}
                onChange={(account) => set(slot.key, account)}
                options={{
                  categoryCodes: slot.categoryCodes,
                  ariaLabel: `Search ${slot.label.toLowerCase()}`,
                  placeholder: 'Search by code or name…',
                  unavailable: restricted ? (account) => (missingFromQuickBooks(account) ? NOT_IN_QUICKBOOKS : null) : undefined,
                }}
              />
              <p className="mt-1 text-2xs text-stone-500">{slot.hint}</p>
              {restricted && missingFromQuickBooks(value) && (
                <p role="alert" className="mt-1 text-2xs font-medium text-amber-700">
                  {value?.name} is not in QuickBooks, so this item will not sync. Pick another account, or add it in
                  QuickBooks with the same account number or name.
                </p>
              )}
            </ModernFieldShell>
          );
        })}
      </div>
    </ModernSection>
  );
}
