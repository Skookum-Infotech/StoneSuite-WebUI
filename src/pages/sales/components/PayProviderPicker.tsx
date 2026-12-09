import type { PayProvider } from '@/types/payLink';

interface PayProviderPickerProps {
  providers: PayProvider[];
  selected: PayProvider;
  onSelect: (provider: PayProvider) => void;
}

const LABEL: Record<PayProvider, string> = { stripe: 'Card (Stripe)', square: 'Square' };

/** A two-way switch between the connected providers, so one set of buttons serves both. */
export function PayProviderPicker({ providers, selected, onSelect }: PayProviderPickerProps) {
  return (
    <div role="radiogroup" aria-label="Pay with" className="mb-2 flex rounded-full bg-stone-100 p-0.5">
      {providers.map((p) => (
        <button
          key={p}
          type="button"
          role="radio"
          aria-checked={p === selected}
          aria-label={LABEL[p]}
          onClick={() => onSelect(p)}
          className={`flex-1 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
            p === selected ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-500 hover:text-stone-700'
          }`}
        >
          {LABEL[p]}
        </button>
      ))}
    </div>
  );
}
