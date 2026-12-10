import { RefreshCw, Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import { AuditDownloadMenu, type AuditDownloadFormat } from './AuditDownloadMenu';

interface Props {
  search: string;
  onSearch: (value: string) => void;
  onRefresh: () => void;
  onDownload: (format: AuditDownloadFormat) => void;
  busy: { refreshing: boolean; downloading: boolean };
}

const buttonClass =
  'flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-xs transition-colors disabled:opacity-50';

/** The one line above the filters: search on the left, actions on the right. */
export function AuditToolbar({ search, onSearch, onRefresh, onDownload, busy }: Props) {
  return (
    <div className="flex items-center justify-between gap-2">
      <div className="relative w-[150px] min-w-0">
        <Search
          className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-stone-400"
          aria-hidden="true"
        />
        <input
          type="search"
          aria-label="Search audit log"
          placeholder="Search"
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          className="h-8 w-full rounded-lg border border-stone-200 bg-white pl-8 pr-2 text-xs text-stone-900 placeholder:text-stone-500 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30"
        />
      </div>
      <div className="flex shrink-0 gap-1.5">
        <button
          type="button"
          onClick={onRefresh}
          disabled={busy.refreshing}
          aria-label="Refresh audit log"
          className={cn(buttonClass, 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50')}
        >
          <RefreshCw className={cn('size-3.5', busy.refreshing && 'animate-spin')} />
          Refresh
        </button>
        <AuditDownloadMenu busy={busy.downloading} onDownload={onDownload} />
      </div>
    </div>
  );
}
