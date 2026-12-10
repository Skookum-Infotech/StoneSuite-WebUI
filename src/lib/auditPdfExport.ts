// The Audit Log's PDF download, laid out like the Sales Order PDF the server
// renders (auditPdfChrome.ts), with one table row per save.
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { toast } from 'sonner';
import { fmtDate, type DocWithAutoTable } from '@/lib/pdfBranding';
import {
  HAIRLINE,
  INK,
  PDF_MARGIN,
  TEXT,
  TINT,
  drawDocumentBlocks,
  drawDocumentFooter,
  drawDocumentHeader,
  drawDocumentMasthead,
} from '@/lib/auditPdfChrome';
import { activityLabel, changeRows, fetchAuditExport } from '@/lib/auditExport';
import type { ReferenceNames } from '@/lib/auditNames';
import { AUDIT_ACTIVITIES, actorLabel, formatAuditTime, resourceLabel } from '@/lib/auditLog';
import type { AuditEntry, AuditFilters } from '@/types/audit';

const COLUMNS = ['FIELD', 'OLD VALUE', 'NEW VALUE'];
const FIELD_WIDTH = 150;
const ENTRY_GAP = 10;
const NOT_SET = 'Not set';

export interface AuditPdfSection {
  /** Record number and type, then the activity. */
  title: string;
  /** When and by whom. */
  meta: string;
  /** [field, old value, new value] per changed field. */
  rows: string[][];
  /** Shown instead of rows when there are no fields to list. */
  note?: string;
}

const shown = (value: string) => (value === '' || value === '—' ? NOT_SET : value);

/** One block of the PDF per entry. */
export function auditPdfSections(entries: AuditEntry[], names: ReferenceNames = {}): AuditPdfSection[] {
  return entries.map((entry) => {
    const changes = changeRows(entry, names);
    const note = changes[0]?.note;
    const record = [entry.recordNumber, resourceLabel(entry.resource)].filter(Boolean).join('  ·  ');
    return {
      title: `${record}${String.fromCharCode(10)}${activityLabel(entry.action)}`,
      meta: `${formatAuditTime(entry.createdAt)}   |   ${actorLabel(entry)}`,
      rows: note ? [] : changes.map((c) => [c.field, shown(c.from), shown(c.to)]),
      note,
    };
  });
}

/** The filters in force, in words, so a printed copy says what it covers. */
export function auditFilterSummary(filters: AuditFilters, userLabel: string): string {
  const parts = [
    filters.search.trim() && `Search: "${filters.search.trim()}"`,
    filters.resource && `Record Type: ${resourceLabel(filters.resource)}`,
    filters.activity && `Activity: ${AUDIT_ACTIVITIES.find((a) => a.value === filters.activity)?.label}`,
    filters.actor && `User: ${userLabel || 'selected user'}`,
    filters.from && `From: ${fmtDate(filters.from)}`,
    filters.to && `To: ${fmtDate(filters.to)}`,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join('   |   ') : 'All entries';
}

/** yyyy-mm-dd in the viewer's time zone. */
function localDay(date: Date): string {
  return date.toLocaleDateString('en-CA');
}

/** The dates the entries cover, for the title and the Period block. */
function periodLabel(entries: AuditEntry[]): string {
  if (entries.length === 0) return 'No entries';
  const days = entries.map((e) => localDay(new Date(e.createdAt))).sort();
  const first = days[0];
  const last = days[days.length - 1];
  return first === last ? first : `${first} to ${last}`;
}

export async function buildAuditPdf(
  entries: AuditEntry[],
  options: { names?: ReferenceNames; summary: string; truncated?: boolean },
): Promise<DocWithAutoTable> {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' }) as DocWithAutoTable;
  const tableWidth = doc.internal.pageSize.getWidth() - PDF_MARGIN * 2;
  const period = periodLabel(entries);

  const bandBottom = await drawDocumentMasthead(doc, 'AUDIT LOG', period);
  const headerBottom = await drawDocumentHeader(doc, bandBottom, {
    label: 'ISSUE DATE',
    value: localDay(new Date()),
    boxLabel: 'ENTRIES',
    boxValue: String(entries.length),
  });
  const startY = drawDocumentBlocks(doc, headerBottom, [
    { label: 'PERIOD', name: period, lines: options.truncated ? ['Newest entries only. Narrow the dates to see the rest.'] : [] },
    { label: 'FILTERS', name: options.summary === 'All entries' ? 'All entries' : 'Filtered', lines: options.summary === 'All entries' ? [] : options.summary.split('   |   ') },
  ]);

  const valueWidth = (tableWidth - FIELD_WIDTH) / 2;
  let y = startY;
  const sections = auditPdfSections(entries, options.names);
  if (sections.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...TEXT);
    doc.text('No audit entries match.', PDF_MARGIN, y + 10);
  }
  for (const section of sections) {
    // Each entry is its own table, so its heading repeats if it runs over a page.
    autoTable(doc, {
      startY: y,
      margin: { left: PDF_MARGIN, right: PDF_MARGIN, top: PDF_MARGIN, bottom: 52 },
      theme: 'grid',
      rowPageBreak: 'avoid',
      styles: { fontSize: 8, cellPadding: 5, textColor: TEXT, lineColor: HAIRLINE, lineWidth: 0.5, valign: 'top' },
      headStyles: { fontStyle: 'bold' },
      head: [
        [
          { content: section.title, styles: { fillColor: INK, textColor: [255, 255, 255] } },
          { content: section.meta, colSpan: 2, styles: { fillColor: INK, textColor: [255, 255, 255], halign: 'right', valign: 'middle', fontStyle: 'normal' } },
        ],
        ...(section.rows.length > 0
          ? [COLUMNS.map((column) => ({ content: column, styles: { fillColor: TINT, textColor: INK, fontSize: 7 } }))]
          : []),
      ],
      body: section.note ? [[{ content: section.note, colSpan: COLUMNS.length }]] : section.rows,
      columnStyles: {
        0: { cellWidth: FIELD_WIDTH, fontStyle: 'bold', textColor: INK },
        1: { cellWidth: valueWidth },
        2: { cellWidth: valueWidth },
      },
      didParseCell: (data) => {
        if (data.section !== 'body') return;
        // A note is plain text, and an empty value reads fainter than a real one.
        if (section.note) data.cell.styles.fontStyle = 'italic';
        if (data.cell.raw === NOT_SET) data.cell.styles.textColor = [168, 162, 158];
      },
    });
    y = doc.lastAutoTable.finalY + ENTRY_GAP;
  }

  drawDocumentFooter(doc, 'Audit Log');
  return doc;
}

/** Downloads the entries matching filters as a PDF. */
export async function downloadAuditPdf(filters: AuditFilters, userLabel: string): Promise<void> {
  const { entries, names, truncated } = await fetchAuditExport(filters);
  const doc = await buildAuditPdf(entries, {
    names,
    summary: auditFilterSummary(filters, userLabel),
    truncated,
  });
  doc.save(`audit-log-${new Date().toISOString().slice(0, 10)}.pdf`);
  toast.success('Downloaded successfully!');
}
