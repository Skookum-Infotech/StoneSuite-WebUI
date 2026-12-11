import { ChevronDown, ChevronRight, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { activityOf, actorLabel, formatAuditTime, recordDeletedMessage, resourceLabel, sentDocument } from '@/lib/auditLog';
import { extractSnapshots } from '@/lib/auditDiff';
import { auditModuleColor, auditRecordPath } from '@/lib/auditRecords';
import { ActivityBadge } from '@/components/tenant/ActivityBadge';
import { AuditChanges } from '@/components/tenant/AuditChanges';
import type { AuditEntry } from '@/types/audit';
import { SentDocumentNotice } from './SentDocumentNotice';

interface Props {
  entry: AuditEntry;
  columns: number;
  expanded: boolean;
  onToggle: () => void;
}

/** One save: its summary line and, when expanded, every field it changed. */
export function AuditRow({ entry, columns, expanded, onToggle }: Props) {
  const snapshots = extractSnapshots(entry.details);
  const sent = sentDocument(entry);
  const name = entry.recordNumber || resourceLabel(entry.resource);

  return (
    <>
      <tr className="transition-colors duration-150 hover:bg-stone-50/60">
        <td className="px-4 py-3 text-stone-500">
          <button
            type="button"
            aria-label={`${expanded ? 'Collapse' : 'Expand'} details for ${name}`}
            aria-expanded={expanded}
            onClick={onToggle}
            className="flex items-center justify-center rounded p-0.5 hover:bg-stone-100"
          >
            {expanded ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
          </button>
        </td>
        <td className="whitespace-nowrap px-4 py-3 tabular-nums text-stone-500">
          {formatAuditTime(entry.createdAt)}
        </td>
        <td className="whitespace-nowrap px-4 py-3">
          <RecordId entry={entry} />
        </td>
        <td className="whitespace-nowrap px-4 py-3 font-medium text-stone-700">
          {resourceLabel(sent?.resource || entry.resource)}
        </td>
        <td className="whitespace-nowrap px-4 py-3">
          <ActivityBadge action={entry.action} />
        </td>
        <td className="whitespace-nowrap px-4 py-3 text-stone-700">{actorLabel(entry)}</td>
      </tr>
      {expanded && (
        <tr className="bg-stone-50/60">
          <td colSpan={columns} className="px-4 py-3">
            {activityOf(entry.action) === 'deleted' ? (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">
                <Trash2 className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                <p>
                  <span className="font-semibold">Record deleted.</span> {recordDeletedMessage(entry)}
                </p>
              </div>
            ) : sent ? (
              <SentDocumentNotice entry={entry} sent={sent} />
            ) : (
              <AuditChanges oldValue={snapshots.old} newValue={snapshots.new} action={entry.action} />
            )}
          </td>
        </tr>
      )}
    </>
  );
}

// The record's human number only — never the raw UUID.
function RecordId({ entry }: { entry: AuditEntry }) {
  if (!entry.recordNumber) return <span className="text-stone-400">—</span>;
  // An emailed-document entry points at the document it sent.
  const sent = sentDocument(entry);
  const resource = sent?.resource || entry.resource;
  const recordId = sent?.recordId || entry.resourceId;
  const className = cn('font-mono text-xs font-bold', auditModuleColor(resource));
  const path = entry.recordDeleted ? null : auditRecordPath(resource, recordId);
  if (!path) return <span className={className}>{entry.recordNumber}</span>;
  return (
    <Link
      to={path}
      aria-label={`Open the audit trail of ${entry.recordNumber}`}
      className={cn(className, 'hover:underline')}
    >
      {entry.recordNumber}
    </Link>
  );
}
