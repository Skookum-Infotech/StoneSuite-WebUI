import { AlertDialog } from 'radix-ui';

interface Props {
  pending: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Focus-trapping confirmation before the Stripe connection is removed. */
export function DisconnectStripeDialog({ pending, onConfirm, onCancel }: Props) {
  return (
    <AlertDialog.Root open onOpenChange={(open) => !open && !pending && onCancel()}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-[9999] bg-black/50 backdrop-blur-[2px]" />
        <AlertDialog.Content className="fixed left-1/2 top-1/2 z-[10000] w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-xl bg-white p-6 shadow-2xl dark:bg-stone-900">
          <AlertDialog.Title className="text-sm font-bold text-stone-900 dark:text-white">Disconnect Stripe?</AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-xs text-stone-600 dark:text-stone-300">
            Open payment links are switched off and your saved keys are deleted. Payments already recorded stay. A customer
            who has a payment link can no longer pay with it.
          </AlertDialog.Description>
          <div className="mt-5 flex justify-end gap-2">
            <AlertDialog.Cancel asChild>
              <button
                type="button"
                disabled={pending}
                aria-label="Cancel"
                className="rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-600 hover:bg-stone-50 disabled:opacity-50"
              >
                Cancel
              </button>
            </AlertDialog.Cancel>
            <button
              type="button"
              onClick={onConfirm}
              disabled={pending}
              aria-label="Disconnect"
              className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
            >
              {pending ? 'Disconnecting…' : 'Disconnect'}
            </button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
