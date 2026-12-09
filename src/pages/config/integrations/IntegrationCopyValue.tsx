import { Copy } from 'lucide-react';
import { toast } from 'sonner';

/** A value to paste into the provider dashboard, with a copy button. */
export function IntegrationCopyValue({ value, label }: { value: string; label: string }) {
  const copy = () =>
    navigator.clipboard.writeText(value).then(
      () => toast.success('Copied.'),
      () => toast.error('Could not copy.'),
    );
  return (
    <div className="mt-1.5 flex items-start gap-2">
      <code className="min-w-0 flex-1 break-all rounded-lg bg-stone-100 px-2.5 py-1.5 text-[11px] text-stone-800 dark:bg-stone-800 dark:text-stone-200">
        {value}
      </code>
      <button
        type="button"
        onClick={copy}
        aria-label={`Copy ${label}`}
        className="shrink-0 rounded-lg border border-stone-300 p-1.5 text-stone-600 hover:bg-stone-50 dark:border-stone-700 dark:text-stone-300 dark:hover:bg-stone-800"
      >
        <Copy className="size-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}
