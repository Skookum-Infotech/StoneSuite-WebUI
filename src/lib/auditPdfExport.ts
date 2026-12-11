// The Audit Log's PDF download: a landscape business report with the report's
// details, the filters and every activity's change history.
import jsPDF from 'jspdf';
import autoTable, { type CellInput, type RowInput, type UserOptions } from 'jspdf-autotable';
import { toast } from 'sonner';
import type { DocWithAutoTable } from '@/lib/pdfBranding';
import {
  GREY,
  HEAD_FILL,
  INK,
  LINE,
  NAVY,
  PDF_MARGIN,
  SHADE,
  drawLetterhead,
  drawPageFurniture,
  drawSectionTitle,
} from '@/lib/auditPdfChrome';
import { AUDIT_EXPORT_MAX_ROWS, fetchAuditExport, localDay } from '@/lib/auditExport';
import {
  auditFilterRows,
  auditPdfEntries,
  auditPeriod,
  dateAndTime,
  type AuditPdfEntry,
} from '@/lib/auditPdfReport';
import type { ReferenceNames } from '@/lib/auditNames';
import { companyProfileService } from '@/services/companyProfileService';
import { useAuthStore } from '@/store/useAuthStore';
import type { AuditEntry, AuditFilters } from '@/types/audit';

// The same headings, in the same order, as the Audit Log table on screen.
const ENTRY_COLUMNS = ['Date', 'Record ID', 'Record Type', 'Activity', 'User'];
const RECORD_ID_COLUMN = 1;
const ACTIVITY_COLUMN = 3;
const CHANGE_COLUMNS = ['Field', 'Old Value', 'New Value'];
// Points, for every column but New Value, which takes the rest of the page.
const COLUMN_WIDTHS = [102, 76, 74, 48, 126, 100, 122];
const MUTED_VALUES = ['Not set', '—'];
const SECTION_GAP = 22;
const FONT_SIZE = 8;
const CELL_PADDING = 6;
// jsPDF sets lines this far apart, as a multiple of the font size.
const LINE_HEIGHT = 1.15;
const DELETED_FILL: [number, number, number] = [254, 232, 232];
const DELETED_TEXT: [number, number, number] = [185, 28, 28];
const COLUMN_GAP = 16;

export interface AuditPdfOptions {
  names?: ReferenceNames;
  /** [label, value] per filter in force. */
  filters?: string[][];
  generatedBy?: string;
  /** True when more entries matched than the download holds. */
  truncated?: boolean;
}

function table(doc: DocWithAutoTable, options: UserOptions): number {
  autoTable(doc, {
    theme: 'grid',
    ...options,
    styles: { fontSize: FONT_SIZE, cellPadding: CELL_PADDING, textColor: INK, lineColor: LINE, lineWidth: 0.5, valign: 'top', ...options.styles },
    headStyles: { fillColor: HEAD_FILL, textColor: NAVY, fontStyle: 'bold', ...options.headStyles },
  });
  return doc.lastAutoTable.finalY;
}

// Report details on the left, filters on the right.
function drawDetails(doc: DocWithAutoTable, top: number, details: string[][], filters: string[][]): number {
  const width = (doc.internal.pageSize.getWidth() - PDF_MARGIN * 2 - COLUMN_GAP) / 2;
  const applied = filters.length > 0 ? filters : [['Filters', 'None (all entries)']];
  const columns = [
    { title: 'Report Details', rows: details, x: PDF_MARGIN },
    { title: 'Applied Filters', rows: applied, x: PDF_MARGIN + width + COLUMN_GAP },
  ];
  const bottoms = columns.map(({ title, rows, x }) =>
    table(doc, {
      startY: drawSectionTitle(doc, title, { x, y: top, width }),
      margin: { left: x },
      tableWidth: width,
      body: rows,
      columnStyles: { 0: { cellWidth: 96, fontStyle: 'bold', fillColor: SHADE } },
    }),
  );
  return Math.max(...bottoms);
}

// One table row per change. An activity's own cells are written on its first row.
function activityRows(entries: AuditPdfEntry[]) {
  return entries.flatMap((entry, index) => {
    const own = [entry.when, entry.recordNumber, entry.module, entry.action, entry.user];
    const lines: CellInput[][] = entry.note
      ? [[{ content: entry.note, colSpan: CHANGE_COLUMNS.length }]]
      : entry.changes;
    return lines.map((line, i) => ({
      own,
      first: i === 0,
      shaded: index % 2 === 1,
      deleted: entry.action === 'Deleted',
      cells: [...(i === 0 ? own : own.map(() => '')), ...line] as RowInput,
    }));
  });
}

/** The height that holds an activity's own cells. A row that continues onto a new
 *  page repeats them, so it must be at least this tall. */
function ownCellsHeight(doc: DocWithAutoTable, own: string[]): number {
  // Measured in the font the cells are drawn in, or short text counts as two lines.
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(FONT_SIZE);
  const lines = own.map((text, i) => doc.splitTextToSize(text, COLUMN_WIDTHS[i] - CELL_PADDING * 2).length);
  return Math.max(...lines) * FONT_SIZE * LINE_HEIGHT + CELL_PADDING * 2;
}

function drawActivities(doc: DocWithAutoTable, startY: number, entries: AuditPdfEntry[]): number {
  const rows = activityRows(entries);
  const width = doc.internal.pageSize.getWidth() - PDF_MARGIN * 2;
  const rest = width - COLUMN_WIDTHS.reduce((sum, w) => sum + w, 0);
  let page = 0;
  let topRow = 0;

  return table(doc, {
    startY,
    margin: { left: PDF_MARGIN, right: PDF_MARGIN, top: 46, bottom: 52 },
    rowPageBreak: 'avoid',
    headStyles: { fillColor: NAVY, textColor: [255, 255, 255], lineColor: [255, 255, 255] },
    head: [
      [
        ...ENTRY_COLUMNS.map((content) => ({ content, rowSpan: 2, styles: { valign: 'middle' as const } })),
        { content: 'Change History', colSpan: CHANGE_COLUMNS.length, styles: { halign: 'center' as const } },
      ],
      CHANGE_COLUMNS,
    ],
    body: rows.map((r) => r.cells),
    columnStyles: Object.fromEntries([...COLUMN_WIDTHS, rest].map((cellWidth, i) => [i, { cellWidth }])),
    didParseCell: (data) => {
      if (data.section !== 'body') return;
      const row = rows[data.row.index];
      // Activities are shaded in turn, so each one reads as a block.
      if (row.shaded) data.cell.styles.fillColor = SHADE;
      if (data.column.index === RECORD_ID_COLUMN) data.cell.styles.fontStyle = 'bold';
      // Only the word "Deleted" and its sentence stand out in red.
      const marked = data.column.index === ACTIVITY_COLUMN || data.column.index === ENTRY_COLUMNS.length;
      if (row.deleted && marked) {
        data.cell.styles.fillColor = DELETED_FILL;
        data.cell.styles.textColor = DELETED_TEXT;
        data.cell.styles.fontStyle = 'bold';
      }
      if (!row.first) data.cell.styles.minCellHeight = ownCellsHeight(doc, row.own);
      if (MUTED_VALUES.includes(String(data.cell.raw))) data.cell.styles.textColor = GREY;
      // No line between the rows of one activity, so its cells read as one.
      if (data.column.index < ENTRY_COLUMNS.length) {
        data.cell.styles.lineWidth = { top: row.first ? 0.5 : 0, left: 0.5, right: 0.5, bottom: 0 };
      }
    },
    willDrawCell: (data) => {
      if (data.section !== 'body') return;
      const current = doc.getCurrentPageInfo().pageNumber;
      if (current !== page) {
        page = current;
        topRow = data.row.index;
      }
      // An activity that runs on to a new page says again which one it is.
      const row = rows[data.row.index];
      if (data.row.index === topRow && !row.first && data.column.index < ENTRY_COLUMNS.length) {
        data.cell.text = doc.splitTextToSize(row.own[data.column.index], data.cell.width - CELL_PADDING * 2);
      }
    },
    didDrawPage: (data) => {
      const y = data.cursor?.y;
      if (!y) return;
      doc.setDrawColor(...LINE);
      doc.setLineWidth(0.5);
      doc.line(PDF_MARGIN, y, PDF_MARGIN + width, y);
    },
  });
}

export async function buildAuditPdf(entries: AuditEntry[], options: AuditPdfOptions = {}): Promise<DocWithAutoTable> {
  const doc = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'landscape' }) as DocWithAutoTable;
  const company = await companyProfileService.get().catch(() => undefined);
  const rows = auditPdfEntries(entries, options.names);
  const now = new Date();
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const generatedAt = `${dateAndTime(now).replaceAll('\n', ', ')} (${timeZone})`;
  const reference = `AUD-${localDay(now).replaceAll('-', '')}-${now.toTimeString().slice(0, 8).replaceAll(':', '')}`;
  const included = options.truncated
    ? `${rows.length} (newest ${AUDIT_EXPORT_MAX_ROWS} only; narrow the dates for the rest)`
    : String(rows.length);

  const days = entries.map((e) => localDay(new Date(e.createdAt))).sort();
  const period = days.length > 0 ? `${days[0]} to ${days[days.length - 1]}` : 'No entries';
  const top = await drawLetterhead(doc, { tenantLogoUrl: company?.logoUrl, period });
  const detailsEnd = drawDetails(
    doc,
    top + SECTION_GAP,
    [
      ['Report reference', reference],
      ['Report period', auditPeriod(entries)],
      ['Generated on', generatedAt],
      ['Generated by', options.generatedBy || '—'],
      ['Activities included', included],
    ],
    options.filters ?? [],
  );

  if (rows.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...INK);
    doc.text('No audit activities match the applied filters.', PDF_MARGIN, detailsEnd + SECTION_GAP);
  } else {
    let y = detailsEnd;
    // The activities start a page of their own when little room is left.
    if (y > doc.internal.pageSize.getHeight() - 170) {
      doc.addPage();
      y = PDF_MARGIN;
    }
    const startY = drawSectionTitle(doc, 'Audit Activities', {
      x: PDF_MARGIN,
      y: y + SECTION_GAP,
      width: doc.internal.pageSize.getWidth() - PDF_MARGIN * 2,
    });
    const end = drawActivities(doc, startY, rows);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...GREY);
    doc.text('End of report', doc.internal.pageSize.getWidth() / 2, end + 14, { align: 'center' });
  }

  drawPageFurniture(doc, { organisation: company?.companyName ?? '', reference, generatedAt });
  return doc;
}

/** Downloads the entries matching filters as a PDF. */
export async function downloadAuditPdf(filters: AuditFilters, userLabel: string): Promise<void> {
  const { entries, names, truncated } = await fetchAuditExport(filters);
  const doc = await buildAuditPdf(entries, {
    names,
    filters: auditFilterRows(filters, userLabel),
    generatedBy: useAuthStore.getState().user?.email,
    truncated,
  });
  doc.save(`audit-log-${localDay(new Date())}.pdf`);
  toast.success('Downloaded successfully!');
}
