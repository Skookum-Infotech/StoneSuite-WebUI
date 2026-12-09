/** Under the invoice's own key, so anything that refreshes the invoice refreshes its links. */
export const payLinkKey = (invoiceId: string) => ['invoice', invoiceId, 'pay-link'] as const;
