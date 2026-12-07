import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Send } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { documentService } from '@/services/documentService';
import { documentSendsKey } from '@/lib/documentSends';
import { recordEmailKey } from '@/lib/recordEmail';
import { apiErrorMessage } from '@/api/tenantClient';
import type { DocumentSendResult } from '@/services/documentService';

interface SendToCustomerDialogProps {
  recordId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  recipientEmail: string;
  label: string;
  onSent: (result: DocumentSendResult) => void;
  /** Who the document is being sent to — switches the dialog's copy between
   *  customer-facing (sales side) and vendor-facing (purchase side) wording.
   *  Defaults to 'customer' so existing sales-page callers need no changes. */
  recipientKind?: 'customer' | 'vendor';
  /** Replaces the request made on confirm. Defaults to the generic record-keyed
   *  send; a purchase order resends through its own endpoint. */
  send?: (idempotencyKey: string) => Promise<DocumentSendResult>;
  /** The document already went out once: the copy says "again" and the success
   *  toast says "Resent". */
  resend?: boolean;
}

const RECIPIENT_COPY = {
  customer: { title: 'Send to customer?', confirm: 'Send to Customer', verb: 'customer' },
  vendor: { title: 'Send to vendor?', confirm: 'Send to Vendor', verb: 'vendor' },
} as const;

const RESEND_COPY = {
  customer: { title: 'Resend to customer?', confirm: 'Resend to Customer' },
  vendor: { title: 'Resend to vendor?', confirm: 'Resend to Vendor' },
} as const;

// Shared across every document detail page that gates a "Send to
// Customer"/"Send to Vendor" quick action behind its own required-field
// validation (sales side: Sales Order, Quote, Estimate, Invoice; purchase
// side: Purchase Order, Vendor Bill, Vendor Credit, Vendor Payment) — the
// backend's document/send route is generic and record-keyed (see
// documentService), so this dialog is too. Controlled: the caller runs its
// own field validation on click and only flips `open` once the record is
// actually sendable.
export function SendToCustomerDialog({
  recordId,
  open,
  onOpenChange,
  recipientEmail,
  label,
  onSent,
  recipientKind = 'customer',
  send: sendRequest,
  resend = false,
}: SendToCustomerDialogProps) {
  const copy = { ...RECIPIENT_COPY[recipientKind], ...(resend ? RESEND_COPY[recipientKind] : {}) };
  // Set when the request succeeded but the email did not go out (see
  // DocumentSendResult.emailSent), which is not an HTTP error.
  const [deliveryError, setDeliveryError] = useState<string | null>(null);
  // One key per opening of the dialog. Every attempt made from it carries the
  // same key, so a retry after a dropped connection can't email the document
  // twice; the next opening gets a new one, so an edited document still goes out.
  const [sendKey, setSendKey] = useState(() => crypto.randomUUID());
  // A failure from an earlier attempt must not greet the next opening of the
  // dialog: reset it when `open` flips on (state adjusted during render, the
  // React-recommended way to reset state on a prop change — not an effect).
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setDeliveryError(null);
      setSendKey(crypto.randomUUID());
    }
  }
  const queryClient = useQueryClient();
  const send = useMutation({
    mutationFn: () => (sendRequest ? sendRequest(sendKey) : documentService.sendToCustomer(recordId, sendKey)),
    onMutate: () => setDeliveryError(null),
    onSuccess: (result) => {
      // The send is recorded whether or not the email went, so the email
      // history changes either way.
      void queryClient.invalidateQueries({ queryKey: documentSendsKey(recordId) });
      // ...and so does the record's Communication tab, which opens with this email.
      void queryClient.invalidateQueries({ queryKey: recordEmailKey(recordId) });
      if (result.emailSent === false) {
        // The send is recorded, but reporting "Sent to …" here would be false.
        // Keep the dialog open with the reason so the user can see it and retry.
        setDeliveryError(result.emailError ?? 'The email could not be delivered.');
        return;
      }
      onOpenChange(false);
      onSent(result);
      // The page-local success text below the action buttons (see each
      // detail page's onSent handler) is easy to miss if the user has
      // already scrolled or navigates right away — this toast is the
      // actual "you did it" confirmation, visible regardless of scroll
      // position and independent of the page staying mounted.
      toast.success(
        result.sentTo.length ? `${resend ? 'Resent' : 'Sent'} to ${result.sentTo.join(', ')}.` : 'Send completed, but no recipients were found.',
      );
    },
  });

  const cancelRef = useRef<HTMLButtonElement>(null);
  const sendRef = useRef<HTMLButtonElement>(null);
  const previouslyFocused = useRef<HTMLElement | null>(null);

  // Hand-rolled portal (no Radix Dialog underneath), so focus trap/return and
  // Escape-to-close have to be done manually here — moving focus in on open
  // and back to the trigger on close, since a portaled dialog otherwise
  // leaves keyboard/screen-reader focus stranded on `document.body`.
  useEffect(() => {
    if (!open) return;
    previouslyFocused.current = document.activeElement as HTMLElement | null;
    cancelRef.current?.focus();
    return () => previouslyFocused.current?.focus?.();
  }, [open]);

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Escape') {
      onOpenChange(false);
      return;
    }
    if (e.key !== 'Tab') return;
    // Only two focusable elements in this dialog — a minimal trap that wraps
    // Tab/Shift+Tab between them instead of leaking into the page behind it.
    if (e.shiftKey && document.activeElement === cancelRef.current) {
      e.preventDefault();
      sendRef.current?.focus();
    } else if (!e.shiftKey && document.activeElement === sendRef.current) {
      e.preventDefault();
      cancelRef.current?.focus();
    }
  }

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="send-to-recipient-dialog-title"
      onClick={(e) => e.target === e.currentTarget && onOpenChange(false)}
      onKeyDown={handleKeyDown}
    >
      <div className="mx-4 w-full max-w-sm rounded-xl bg-white p-6 shadow-2xl">
        <div className="mb-4 flex items-center gap-3">
          <div className="flex size-9 flex-shrink-0 items-center justify-center rounded-full bg-brand/10">
            <Send className="size-4 text-stone-700" />
          </div>
          <div>
            <h3 id="send-to-recipient-dialog-title" className="text-sm font-bold text-stone-900">
              {copy.title}
            </h3>
            <p className="text-xs text-stone-500 mt-0.5">{resend ? 'An email with this order will be sent again.' : 'An email with this order will be sent.'}</p>
          </div>
        </div>

        <p className="text-xs text-stone-600 mb-4">
          {recipientEmail ? (
            <>
              <span className="font-semibold">{label}</span> will be emailed to{' '}
              <span className="font-semibold">{recipientEmail}</span>.
            </>
          ) : (
            <>
              <span className="font-semibold">{label}</span> will be emailed to the {copy.verb}'s email on file.
            </>
          )}
        </p>

        {send.error && (
          <p className="mb-3 text-xs text-destructive">
            {apiErrorMessage(send.error, 'Failed to send document.')}
          </p>
        )}
        {deliveryError && (
          <p role="alert" className="mb-3 text-xs text-destructive">
            {deliveryError}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <button
            ref={cancelRef}
            type="button"
            onClick={() => onOpenChange(false)}
            disabled={send.isPending}
            aria-label={`Cancel ${resend ? 'resending' : 'sending'} to ${copy.verb}`}
            className="rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-600 hover:bg-stone-50 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            ref={sendRef}
            type="button"
            onClick={() => send.mutate()}
            disabled={send.isPending}
            aria-label={`Confirm ${resend ? 'resend' : 'send'} to ${copy.verb}`}
            className="rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-stone-900 hover:bg-brand-hover disabled:opacity-50 disabled:cursor-not-allowed active:scale-95 transition-all"
          >
            {send.isPending ? (resend ? 'Resending…' : 'Sending…') : copy.confirm}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
