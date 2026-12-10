import type { PayLinkChoice, PayProvider } from '@/types/payLink';
import { INTEGRATIONS } from './integrationsCatalog';

interface PaymentLinkChoiceMarkProps {
  choice: Exclude<PayLinkChoice, 'none'>;
}

/** The logo, or both logos, for a payment link choice. */
export function PaymentLinkChoiceMark({ choice }: PaymentLinkChoiceMarkProps) {
  const providers: PayProvider[] = choice === 'both' ? ['stripe', 'square'] : [choice];
  return (
    <>
      {providers.map((p) => (
        <img key={p} src={INTEGRATIONS.find((i) => i.id === p)?.logo} alt="" className="size-5 object-contain" />
      ))}
    </>
  );
}
