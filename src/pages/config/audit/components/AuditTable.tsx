import { Inbox } from 'lucide-react';
import { useState } from 'react';
import type { AuditEntry } from '@/types/audit';
import { AuditRow } from './AuditRow';

const HEADINGS = ['Date', 'Record ID', 'Record Type', 'Activity', 'User'];
const COLUMN_COUNT = HEADINGS.length + 1;
const SKELETON_ROWS = 6;

interface Props {
  entries: AuditEntry[];
  isLoading: boolean;
}

// Renders one page of audit entries in the order the server returned them
// (newest-first, per GET /api/tenant/audit) — never re-sorted client-side.
export function AuditTable({ entries, isLoading }: Props) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  return (
    <div className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
      <div className="overflow-x-auto modal-scrollbar">
        <table className="w-full min-w-[720px] text-left text-xs">
          <thead className="border-b border-stone-200 bg-table-header">
            <tr>
              <th className="w-8 px-4 py-3">
                <span className="sr-only">Details</span>
              </th>
              {HEADINGS.map((h) => (
                <th key={h} className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-stone-500">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {isLoading ? (
              Array.from({ length: SKELETON_ROWS }, (_, i) => <SkeletonRow key={i} />)
            ) : entries.length > 0 ? (
              entries.map((entry) => (
                <AuditRow
                  key={entry.id}
                  entry={entry}
                  columns={COLUMN_COUNT}
                  expanded={expandedId === entry.id}
                  onToggle={() => setExpandedId((id) => (id === entry.id ? null : entry.id))}
                />
              ))
            ) : (
              <tr>
                <td colSpan={COLUMN_COUNT} className="py-16 text-center">
                  <div className="flex flex-col items-center gap-3">
                    <div className="rounded-2xl bg-stone-100 p-4">
                      <Inbox className="size-6 text-stone-400" />
                    </div>
                    <p className="text-sm font-semibold text-stone-700">No audit entries match.</p>
                    <p className="text-xs text-stone-500">Try adjusting the search or filters above.</p>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function SkeletonRow() {
  return (
    <tr>
      <td className="px-4 py-3" />
      {HEADINGS.map((h) => (
        <td key={h} className="px-4 py-3">
          <div className="h-3 w-24 animate-pulse rounded bg-stone-100" />
        </td>
      ))}
    </tr>
  );
}
