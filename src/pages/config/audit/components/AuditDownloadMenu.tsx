import { useState } from 'react';
import { ChevronDown, Download, FileSpreadsheet, FileText } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

export type AuditDownloadFormat = 'pdf' | 'csv';

const OPTIONS = [
  { format: 'pdf', label: 'Download PDF', icon: FileText },
  { format: 'csv', label: 'Download CSV', icon: FileSpreadsheet },
] as const;

interface Props {
  busy: boolean;
  onDownload: (format: AuditDownloadFormat) => void;
}

/** The single Download button, which asks for the file type. The file holds
 *  whatever the page's filters, dates included, select. */
export function AuditDownloadMenu({ busy, onDownload }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={busy}
          aria-label="Download audit log"
          className="flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-brand bg-brand px-3 text-xs font-semibold text-stone-900 transition-colors hover:brightness-95 disabled:opacity-50"
        >
          <Download className="size-3.5" />
          Download
          <ChevronDown className="size-3.5" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-44 p-1">
        {OPTIONS.map(({ format, label, icon: Icon }) => (
          <button
            key={format}
            type="button"
            aria-label={label}
            onClick={() => {
              setOpen(false);
              onDownload(format);
            }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-stone-700 hover:bg-stone-100 focus-visible:bg-stone-100 focus-visible:outline-none"
          >
            <Icon className="size-3.5" aria-hidden="true" />
            {label}
          </button>
        ))}
      </PopoverContent>
    </Popover>
  );
}
