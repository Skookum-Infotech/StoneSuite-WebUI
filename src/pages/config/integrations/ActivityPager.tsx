import { ChevronLeft, ChevronRight } from 'lucide-react';
import { ACTIVITY_PAGE_SIZE } from '@/lib/quickbooksQuery';

interface ActivityPagerProps {
  /** Zero-based current page, already within range. */
  page: number;
  total: number;
  onPage: (page: number) => void;
  /** Names the list for screen readers, e.g. "problems" or "activity". */
  label: string;
}

const BUTTON =
  'inline-flex size-7 items-center justify-center rounded-md border border-stone-200 text-stone-600 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-stone-700 dark:text-stone-300 dark:hover:bg-stone-800';

/**
 * "1–8 of 41" with previous and next buttons. It renders nothing while everything
 * fits on one page, so a short list has no empty chrome.
 */
export function ActivityPager({ page, total, onPage, label }: ActivityPagerProps) {
  if (total <= ACTIVITY_PAGE_SIZE) return null;
  const from = page * ACTIVITY_PAGE_SIZE + 1;
  const to = Math.min(total, (page + 1) * ACTIVITY_PAGE_SIZE);
  return (
    <nav aria-label={`${label} pages`} className="mt-auto flex items-center justify-between pt-3">
      <p className="text-xs text-stone-500" aria-live="polite">
        {from}–{to} of {total}
      </p>
      <div className="flex gap-1.5">
        <button
          type="button"
          onClick={() => onPage(page - 1)}
          disabled={page === 0}
          aria-label={`Previous page of ${label}`}
          className={BUTTON}
        >
          <ChevronLeft className="size-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => onPage(page + 1)}
          disabled={to >= total}
          aria-label={`Next page of ${label}`}
          className={BUTTON}
        >
          <ChevronRight className="size-4" aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}
