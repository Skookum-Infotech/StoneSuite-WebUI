import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { formatAuditTime, UNKNOWN_ACTOR_LABEL } from '@/lib/auditLog';
import { ActivityBadge } from '@/components/tenant/ActivityBadge';
import { AuditChanges } from '@/components/tenant/AuditChanges';
import type { AuditEntry } from '@/services/crmService';

const HEADINGS = ['Date', 'Activity', 'User'];

/**
 * The Audit section of a record page, laid out like the Audit Log. Record and
 * module columns are left out: the page already says which record this is.
 */
export function RecordAuditTable({ entries }: { entries: AuditEntry[] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-stone-200 bg-white">
      <table className="w-full border-collapse text-xs">
        <thead className="bg-table-header">
          <tr className="border-b border-stone-100">
            <th className="w-10 px-3 py-2">
              <span className="sr-only">Details</span>
            </th>
            {HEADINGS.map((h) => (
              <th key={h} className="whitespace-nowrap px-3 py-2 text-left text-2xs font-semibold uppercase tracking-wide text-stone-500">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {entries.map((entry, i) => (
            <Row key={`${entry.at}-${i}`} entry={entry} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Row({ entry }: { entry: AuditEntry }) {
  const [expanded, setExpanded] = useState(false);
  const at = formatAuditTime(entry.at);

  return (
    <>
      <tr className="border-b border-stone-50 transition-colors hover:bg-stone-50/60">
        <td className="px-3 py-2.5 text-stone-500">
          <button
            type="button"
            aria-label={`${expanded ? 'Collapse' : 'Expand'} details for ${at}`}
            aria-expanded={expanded}
            onClick={() => setExpanded((v) => !v)}
            className="flex items-center justify-center rounded p-0.5 hover:bg-stone-100"
          >
            {expanded ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
          </button>
        </td>
        <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-stone-500">{at}</td>
        <td className="whitespace-nowrap px-3 py-2.5">
          <ActivityBadge action={entry.action} />
        </td>
        <td className="whitespace-nowrap px-3 py-2.5 text-stone-700">{entry.actorName || UNKNOWN_ACTOR_LABEL}</td>
      </tr>
      {expanded && (
        <tr className="bg-stone-50/60">
          <td colSpan={HEADINGS.length + 1} className="px-3 py-3">
            <AuditChanges oldValue={entry.oldValue} newValue={entry.newValue} action={entry.action} />
          </td>
        </tr>
      )}
    </>
  );
}
