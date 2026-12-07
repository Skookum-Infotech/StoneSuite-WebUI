import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery } from '@tanstack/react-query';
import { FilePlus } from 'lucide-react';
import { vendorCreditService } from '@/services/vendorCreditService';
import { apiErrorMessage } from '@/api/tenantClient';
import { useApplyMutation } from '@/hooks/useApplyMutation';
import { useModalDialog } from '@/hooks/useModalDialog';
import { fieldCls, fieldLabelCls } from '@/components/crm/formUtils';
import { VendorBillPicker, type VendorBillRef } from '@/pages/purchases/vendor-payment/components/VendorBillPicker';
import type { VendorCredit } from '@/types/vendorCredit';
import { formatMoney, currencyCodeFor } from '@/lib/formatMoney';
import { lookupService } from '@/services/lookupService';
import { ModalShell } from '@/components/ui/ModalShell';

// Applies part of a vendor credit's unapplied balance to one vendor bill.
// Reuses VendorBillPicker (vendor-payment/components) rather than
// duplicating it — the bill-picking UX (scoped to one vendor, payable
// statuses only, balance due shown) is identical whether the caller is a
// Vendor Payment or a Vendor Credit.
//
// The amount is capped server-side at min(credit.unappliedAmount,
// bill.balanceDue) and *rejected* rather than clamped when it exceeds that,
// so the input is bounded client-side too — but the server's answer is the
// one that counts, since the bill's balance can move between render and
// submit.
export function ApplyToBillDialog({ credit, onClose, onApplied }: {
  credit: VendorCredit;
  onClose: () => void;
  onApplied: (updated: VendorCredit) => void;
}) {
  const contentRef = useModalDialog(onClose);
  const { data: lookups } = useQuery({ queryKey: ['crm-lookups'], queryFn: lookupService.getCrmLookups, staleTime: 10 * 60 * 1000 });
  const [bill, setBill] = useState<VendorBillRef | null>(null);
  // A vendor credit carries no currency of its own; it is applied in the bill's.
  const currencyCode = currencyCodeFor(lookups, bill?.currencyId);
  const currency = (n: number) => formatMoney(n, currencyCode);
  const [amount, setAmount] = useState('');

  const apply = useApplyMutation({
    send: (r, key) => vendorCreditService.apply(r.sourceId, r.targetId, r.amount, key),
    onSuccess: onApplied,
    refresh: [
      ['vendor-credit', credit.id], ['vendor-credits'],
      ['vendor-bill'], ['vendor-bills'], ['vendor-bill-payments'], ['vendor-bill-picker'],
    ],
  });

  const parsedAmount = parseFloat(amount);
  const cap = bill ? Math.min(credit.unappliedAmount, bill.balanceDue) : credit.unappliedAmount;
  const overCap = Number.isFinite(parsedAmount) && parsedAmount > cap;
  const validAmount = Number.isFinite(parsedAmount) && parsedAmount > 0 && !overCap;
  const request = bill ? { sourceId: credit.id, targetId: bill.id, amount: parsedAmount } : null;
  const retrying = request !== null && apply.isRetry(request);

  return createPortal(
    <ModalShell
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="apply-vendor-credit-dialog-title"
      onDismiss={onClose}
    >
      <div ref={contentRef} tabIndex={-1} className="mx-4 w-full max-w-sm rounded-xl bg-white p-6 shadow-2xl outline-none">
        <div className="mb-4 flex items-center gap-3">
          <div className="flex size-9 flex-shrink-0 items-center justify-center rounded-full bg-emerald-100">
            <FilePlus className="size-4 text-emerald-600" />
          </div>
          <div>
            <h3 id="apply-vendor-credit-dialog-title" className="text-sm font-bold text-stone-900">
              Apply to vendor bill
            </h3>
            <p className="text-xs text-stone-500 mt-0.5">
              Unapplied balance: {currency(credit.unappliedAmount)}
            </p>
          </div>
        </div>

        <div className="space-y-3">
          <div>
            <label className={fieldLabelCls}>Vendor Bill</label>
            <div className="mt-1.5">
              <VendorBillPicker
                vendor={credit.vendor}
                value={bill}
                onChange={setBill}
                excludeIds={credit.applications.map((a) => a.vendorBillId)}
              />
            </div>
          </div>
          <div>
            <label htmlFor="vc-apply-amount" className={fieldLabelCls}>Amount</label>
            <input
              id="vc-apply-amount"
              type="number"
              min="0.01"
              max={cap}
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className={`${fieldCls} mt-1.5`}
              aria-label="Application amount"
            />
            {bill && (
              <p className="mt-1 text-2xs text-stone-500">
                At most {currency(cap)} — the smaller of this credit's unapplied balance and the bill's balance due.
              </p>
            )}
            {overCap && !retrying && (
              <p role="alert" className="mt-1 text-2xs text-destructive">
                Amount exceeds the available balance of {currency(cap)}.
              </p>
            )}
          </div>
        </div>

        {apply.error && (
          <p role="alert" className="mt-3 text-xs text-destructive">
            {apiErrorMessage(apply.error, 'Failed to apply vendor credit.')}
          </p>
        )}

        <div className="flex justify-end gap-2 mt-4">
          <button
            type="button"
            onClick={onClose}
            disabled={apply.isPending}
            className="rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-600 hover:bg-stone-50 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => apply.mutate(request!)}
            disabled={apply.isPending || !bill || !(validAmount || retrying)}
            className="rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-stone-900 hover:bg-brand-hover disabled:opacity-50 disabled:cursor-not-allowed active:scale-95 transition-all"
          >
            {apply.isPending ? 'Applying…' : 'Apply'}
          </button>
        </div>
      </div>
    </ModalShell>,
    document.body,
  );
}
