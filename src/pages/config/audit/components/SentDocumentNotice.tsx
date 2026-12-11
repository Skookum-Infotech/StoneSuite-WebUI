import { Link } from 'react-router-dom';
import { actorLabel, formatAuditTime, type SentDocument } from '@/lib/auditLog';
import { auditRecordPath } from '@/lib/auditRecords';
import type { AuditEntry } from '@/types/audit';

interface Props {
  entry: AuditEntry;
  sent: SentDocument;
}

const HEADINGS = ['Document', 'Sent To', 'Sent By', 'Sent On'];

/** The expanded view of an emailed document, laid out like the changed-fields
 *  table the other entries show. */
export function SentDocumentNotice({ entry, sent }: Props) {
  const path = auditRecordPath(sent.resource, sent.recordId);
  const name = [sent.type, entry.recordNumber].filter(Boolean).join(' ');

  return (
    <table className="w-full border border-stone-200 bg-white text-left text-2xs" aria-label="Email details">
      <thead className="bg-stone-50 uppercase tracking-wider text-stone-500">
        <tr>
          {HEADINGS.map((heading) => (
            <th key={heading} className="px-3 py-2 font-semibold">
              {heading}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        <tr className="align-top text-stone-800">
          <td className="px-3 py-2 font-medium">
            {path ? (
              <Link to={path} aria-label={`View ${name}`} className="text-stone-900 underline underline-offset-2">
                {name}
              </Link>
            ) : (
              name
            )}
          </td>
          <td className="break-all px-3 py-2">{sent.to || '—'}</td>
          <td className="break-all px-3 py-2">{actorLabel(entry)}</td>
          <td className="whitespace-nowrap px-3 py-2">{formatAuditTime(entry.createdAt)}</td>
        </tr>
      </tbody>
    </table>
  );
}
