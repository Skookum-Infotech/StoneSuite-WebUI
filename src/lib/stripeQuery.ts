export const STRIPE_STATUS_KEY = ['stripe', 'status'] as const;

/** Under the invoice's own key, so anything that refreshes the invoice refreshes its link. */
export const payLinkKey = (invoiceId: string) => ['invoice', invoiceId, 'pay-link'] as const;
