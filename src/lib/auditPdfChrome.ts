// The masthead, letterhead, detail blocks and footer of the server-rendered
// document PDFs (Backend docpdf/), drawn here so the Audit Log PDF matches the
// Sales Order a customer receives. Sizes follow docpdf, converted from mm.
import { companyProfileService } from '@/services/companyProfileService';
import { loadPngDataUrl, loadTenantLogo, type DocWithAutoTable } from '@/lib/pdfBranding';

type Rgb = [number, number, number];

const MM = 72 / 25.4;
export const PDF_MARGIN = 15 * MM;
export const INK: Rgb = [28, 25, 23];
export const TEXT: Rgb = [41, 37, 36];
export const MUTED: Rgb = [87, 83, 78];
const SUBTLE: Rgb = [120, 113, 108];
export const HAIRLINE: Rgb = [231, 229, 228];
export const TINT: Rgb = [245, 245, 244];
const WHITE: Rgb = [255, 255, 255];
const LIME: Rgb = [194, 245, 137];
const LIME_DEEP: Rgb = [132, 204, 22];

const BAND_H = 26 * MM;
const ACCENT_H = MM;
const LOGO_MAX_W = 50 * MM;
const LOGO_MAX_H = 12 * MM;
const LOGO_GAP = 10 * MM;
const SECTION_GAP = 6 * MM;
const META_X = 146 * MM;
const GRADIENT: { at: number; colour: Rgb }[] = [
  { at: 0, colour: [0, 18, 25] },
  { at: 0.15, colour: [0, 95, 115] },
  { at: 0.52, colour: [10, 41, 67] },
  { at: 1, colour: [5, 13, 26] },
];
const GRADIENT_STEPS = 200;

function gradientAt(position: number): Rgb {
  const next = Math.max(1, GRADIENT.findIndex((s) => s.at >= position));
  const from = GRADIENT[next - 1];
  const to = GRADIENT[next];
  const t = (position - from.at) / (to.at - from.at);
  return from.colour.map((c, i) => Math.round(c + (to.colour[i] - c) * t)) as Rgb;
}

/** Draws the gradient band with both logos and the title, returning the y below it. */
export async function drawDocumentMasthead(doc: DocWithAutoTable, title: string, subtitle: string): Promise<number> {
  const pageWidth = doc.internal.pageSize.getWidth();
  const slice = pageWidth / GRADIENT_STEPS;
  for (let i = 0; i < GRADIENT_STEPS; i++) {
    doc.setFillColor(...gradientAt((i + 0.5) / GRADIENT_STEPS));
    // The overlap hides hairline seams between slices.
    doc.rect(i * slice, 0, slice + 0.5, BAND_H, 'F');
  }
  doc.setFillColor(...LIME);
  doc.rect(0, BAND_H, pageWidth, ACCENT_H, 'F');

  // As on the server's PDFs: the bundled client logo until the tenant uploads one.
  const company = await companyProfileService.get().catch(() => undefined);
  const logos = await Promise.all([
    loadPngDataUrl('/logo-white-cropped.png'),
    company?.logoUrl ? loadTenantLogo() : loadPngDataUrl('/client-logo-default.png'),
  ]);
  let x = PDF_MARGIN;
  for (const logo of logos) {
    if (!logo) continue;
    const scale = Math.min(LOGO_MAX_W / logo.width, LOGO_MAX_H / logo.height);
    const width = logo.width * scale;
    const height = logo.height * scale;
    doc.addImage(logo.dataUrl, 'PNG', x, (BAND_H - height) / 2, width, height, undefined, 'SLOW');
    x += width + LOGO_GAP;
  }

  const right = pageWidth - PDF_MARGIN;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(...WHITE);
  doc.text(title, right, 37, { align: 'right' });
  doc.setFontSize(11);
  doc.setTextColor(...LIME);
  doc.text(subtitle, right, 55, { align: 'right' });
  return BAND_H + ACCENT_H;
}

/** The company on the left; the date and the entry count, highlighted, on the right. */
export async function drawDocumentHeader(
  doc: DocWithAutoTable,
  top: number,
  meta: { label: string; value: string; boxLabel: string; boxValue: string },
): Promise<number> {
  const right = doc.internal.pageSize.getWidth() - PDF_MARGIN;
  const y = top + 8 * MM;

  let sellerY = y + 14;
  const company = await companyProfileService.get().catch(() => undefined);
  if (company?.companyName) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(...INK);
    doc.text(company.companyName, PDF_MARGIN, sellerY);
    sellerY += 15;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...MUTED);
    const a = company.billingAddress;
    const lines = [
      [a?.line1, a?.suite].filter(Boolean).join(', '),
      a?.line2,
      [a?.city, a?.state, a?.zip].filter(Boolean).join(' '),
      a?.country,
    ].filter(Boolean) as string[];
    for (const line of lines) {
      doc.text(line, PDF_MARGIN, sellerY);
      sellerY += 13;
    }
  }

  const left = META_X + 3.5 * MM;
  const end = right - 3.5 * MM;
  const boxH = 11 * MM;
  const boxes = [
    { label: meta.label, value: meta.value },
    { label: meta.boxLabel, value: meta.boxValue },
  ];
  let boxY = y;
  for (const box of boxes) {
    doc.setFillColor(...LIME);
    doc.roundedRect(META_X, boxY, right - META_X, boxH, 2 * MM, 2 * MM, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...TEXT);
    doc.text(box.label, left, boxY + boxH / 2 + 4);
    doc.setFontSize(12);
    doc.setTextColor(...INK);
    doc.text(box.value, end, boxY + boxH / 2 + 4, { align: 'right' });
    boxY += boxH + 1.5 * MM;
  }

  return Math.max(sellerY, boxY) + SECTION_GAP;
}

/** Two labelled blocks side by side, as Bill To and Ship To are. */
export function drawDocumentBlocks(
  doc: DocWithAutoTable,
  top: number,
  blocks: { label: string; name: string; lines: string[] }[],
): number {
  let bottom = top;
  blocks.forEach((block, index) => {
    const x = index === 0 ? PDF_MARGIN : 110 * MM;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...SUBTLE);
    doc.text(block.label, x, top + 8);
    doc.setFillColor(...LIME_DEEP);
    doc.rect(x, top + 4.4 * MM, 10 * MM, 0.5 * MM, 'F');
    let y = top + 6.6 * MM + 10;
    doc.setFontSize(10);
    doc.setTextColor(...INK);
    doc.text(block.name, x, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...MUTED);
    for (const line of block.lines) {
      const wrapped: string[] = doc.splitTextToSize(line, 85 * MM);
      doc.text(wrapped, x, (y += 4.5 * MM));
      y += (wrapped.length - 1) * 4.5 * MM;
    }
    bottom = Math.max(bottom, y);
  });
  return bottom + SECTION_GAP;
}

export function drawDocumentFooter(doc: DocWithAutoTable, label: string): void {
  const width = doc.internal.pageSize.getWidth();
  const y = 282 * MM;
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    doc.setDrawColor(...HAIRLINE);
    doc.setLineWidth(0.5);
    doc.line(PDF_MARGIN, y, width - PDF_MARGIN, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...SUBTLE);
    doc.text(label, PDF_MARGIN, y + 12);
    doc.text(`Page ${page} of ${pages}`, width - PDF_MARGIN, y + 12, { align: 'right' });
  }
}
