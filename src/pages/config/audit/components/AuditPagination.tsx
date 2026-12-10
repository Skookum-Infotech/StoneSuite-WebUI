import { ChevronLeft, ChevronRight } from 'lucide-react';

interface Props {
  shown: number;
  total: number;
  hasNext: boolean;
  hasPrev: boolean;
  onPage: (direction: 'next' | 'prev') => void;
}

const buttonClass =
  'flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40';

// Previous/Next only — the server's keyset cursor has no notion of "page N".
export function AuditPagination({ shown, total, hasNext, hasPrev, onPage }: Props) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-1">
      <p className="text-xs tabular-nums text-stone-500">
        Showing {shown} of {total}
      </p>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onPage('prev')}
          disabled={!hasPrev}
          aria-label="Previous page"
          className={`${buttonClass} border-stone-200 bg-white text-stone-600 hover:bg-stone-50`}
        >
          <ChevronLeft className="size-3.5" />
          Previous
        </button>
        <button
          type="button"
          onClick={() => onPage('next')}
          disabled={!hasNext}
          aria-label="Next page"
          className={`${buttonClass} border-brand bg-brand text-stone-900 hover:brightness-95`}
        >
          Next
          <ChevronRight className="size-3.5" />
        </button>
      </div>
    </div>
  );
}
