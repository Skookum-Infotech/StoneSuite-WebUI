import { Link } from 'react-router-dom';
import { MailCheck } from 'lucide-react';
import { actorLabel, formatAuditTime, type SentDocument } from '@/lib/auditLog';
import { auditRecordPath } from '@/lib/auditRecords';
import type { AuditEntry } from '@/types/audit';

interface Props {
  entry: AuditEntry;
  sent: SentDocument;
}

/** The expanded view of an emailed document: what went, to whom, by whom and when. */
export function SentDocumentNotice({ entry, sent }: Props) {
  const path = auditRecordPath(sent.resource, sent.recordId);
  const name = [sent.type, entry.recordNumber].filter(Boolean).join(' ');
  const facts = [
    { label: 'Sent to', value: sent.to || '—' },
    { label: 'Sent by', value: actorLabel(entry) },
    { label: 'Sent on', value: formatAuditTime(entry.createdAt) },
  ];

  return (
    <div className="rounded-lg border border-stone-200 bg-white p-4">
      <div className="flex items-center gap-3">
        <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent">
          <MailCheck className="size-4 text-accent-foreground" aria-hidden="true" />
        </div>
        <div>
          <p className="text-xs font-semibold text-stone-900">Email sent</p>
          <p className="text-xs text-stone-500">{name} was emailed to the recipient.</p>
        </div>
        {path && (
          <Link
            to={path}
            aria-label={`View ${name}`}
            className="ml-auto rounded-lg border border-stone-200 px-3 py-1.5 text-xs text-stone-700 hover:bg-stone-50"
          >
            View {sent.type}
          </Link>
        )}
      </div>
      <dl className="mt-3 grid gap-3 border-t border-stone-100 pt-3 sm:grid-cols-3">
        {facts.map((fact) => (
          <div key={fact.label}>
            <dt className="text-2xs font-semibold uppercase tracking-wider text-stone-500">{fact.label}</dt>
            <dd className="mt-0.5 break-all text-xs text-stone-900">{fact.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
