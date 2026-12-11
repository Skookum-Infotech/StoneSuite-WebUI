// The Audit Log PDF's frame: the letterhead on the first page, section titles,
// and the running header and footer. The letterhead is a dark band with the logos.
import { loadPngDataUrl, type DocWithAutoTable } from '@/lib/pdfBranding';

type Rgb = [number, number, number];

export const PDF_MARGIN = 36;
export const INK: Rgb = [24, 28, 36];
export const NAVY: Rgb = [20, 42, 74];
export const GREY: Rgb = [100, 108, 120];
export const LINE: Rgb = [203, 209, 218];
export const HEAD_FILL: Rgb = [232, 236, 242];
export const SHADE: Rgb = [247, 248, 250];

const FOOTER_INSET = 36;
const TITLE = 'Audit Log Report';
const BAND_HEIGHT = 72;
const BAND_TITLE = 'AUDIT LOG';
const LOGO_HEIGHT = 34;
const TENANT_LOGO_MAX_WIDTH = 130;
const LOGO_GAP = 20;
// jsPDF has no simple gradient fill, so the band is drawn as thin strips.
const GRADIENT_STEPS = 240;
const GRADIENT: [number, Rgb][] = [
  [0, [2, 24, 33]],
  [0.12, [0, 90, 108]],
  [0.45, [11, 38, 68]],
  [1, [5, 10, 24]],
];
const WHITE: Rgb = [255, 255, 255];
const LIME: Rgb = [194, 245, 137];

function gradientColour(at: number): Rgb {
  const next = GRADIENT.findIndex(([stop]) => stop >= at);
  const [fromStop, from] = GRADIENT[Math.max(next - 1, 0)];
  const [toStop, to] = GRADIENT[Math.max(next, 0)];
  const part = toStop === fromStop ? 0 : (at - fromStop) / (toStop - fromStop);
  return from.map((c, i) => Math.round(c + (to[i] - c) * part)) as Rgb;
}

function drawBand(doc: DocWithAutoTable): void {
  const step = doc.internal.pageSize.getWidth() / GRADIENT_STEPS;
  for (let i = 0; i < GRADIENT_STEPS; i++) {
    doc.setFillColor(...gradientColour(i / (GRADIENT_STEPS - 1)));
    // Overlapped by half a point so no seams show between strips.
    doc.rect(i * step, 0, step + 0.5, BAND_HEIGHT, 'F');
  }
}

/** The StoneSuite logo, then the tenant's own (the default client logo until one
 *  is uploaded). A logo that cannot be loaded is left out. */
async function drawLogos(doc: DocWithAutoTable, tenantLogoUrl: string | undefined): Promise<void> {
  const logos = await Promise.all([
    loadPngDataUrl('/logo-white-cropped.png'),
    loadPngDataUrl(tenantLogoUrl || '/client-logo-default.png'),
  ]);
  let x = PDF_MARGIN;
  for (const logo of logos) {
    if (!logo) continue;
    const scale = Math.min(LOGO_HEIGHT / logo.height, TENANT_LOGO_MAX_WIDTH / logo.width);
    const width = logo.width * scale;
    const height = logo.height * scale;
    doc.addImage(logo.dataUrl, 'PNG', x, (BAND_HEIGHT - height) / 2, width, height, undefined, 'SLOW');
    x += width + LOGO_GAP;
  }
}

function write(
  doc: DocWithAutoTable,
  value: string,
  at: { x: number; y: number; size: number; colour: Rgb; bold?: boolean; align?: 'left' | 'right' },
): void {
  doc.setFont('helvetica', at.bold ? 'bold' : 'normal');
  doc.setFontSize(at.size);
  doc.setTextColor(...at.colour);
  doc.text(value, at.x, at.y, { align: at.align ?? 'left' });
}

function rule(doc: DocWithAutoTable, y: number, weight: number, colour: Rgb): void {
  doc.setDrawColor(...colour);
  doc.setLineWidth(weight);
  doc.line(PDF_MARGIN, y, doc.internal.pageSize.getWidth() - PDF_MARGIN, y);
}

/** The dark band: both logos on the left, the report's name and the dates it
 *  covers on the right. Returns the y below. */
export async function drawLetterhead(
  doc: DocWithAutoTable,
  info: { tenantLogoUrl?: string; period: string },
): Promise<number> {
  const right = doc.internal.pageSize.getWidth() - PDF_MARGIN;
  drawBand(doc);
  await drawLogos(doc, info.tenantLogoUrl);
  write(doc, BAND_TITLE, { x: right, y: 36, size: 18, colour: WHITE, bold: true, align: 'right' });
  write(doc, info.period, { x: right, y: 52, size: 9.5, colour: LIME, bold: true, align: 'right' });
  return BAND_HEIGHT;
}

/** A section title over a thin rule, `width` points wide. Returns the y below. */
export function drawSectionTitle(
  doc: DocWithAutoTable,
  title: string,
  at: { x: number; y: number; width: number },
): number {
  write(doc, title, { x: at.x, y: at.y, size: 10, colour: NAVY, bold: true });
  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.75);
  doc.line(at.x, at.y + 5, at.x + at.width, at.y + 5);
  return at.y + 12;
}

/** Page numbers and the generation time on every page; the report's name and
 *  reference at the top of every page after the first. */
export function drawPageFurniture(
  doc: DocWithAutoTable,
  info: { organisation: string; reference: string; generatedAt: string },
): void {
  const right = doc.internal.pageSize.getWidth() - PDF_MARGIN;
  const y = doc.internal.pageSize.getHeight() - FOOTER_INSET;
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    if (page > 1) {
      const heading = [info.organisation, TITLE].filter(Boolean).join('  |  ');
      write(doc, heading, { x: PDF_MARGIN, y: 28, size: 8, colour: GREY });
      write(doc, info.reference, { x: right, y: 28, size: 8, colour: GREY, align: 'right' });
      rule(doc, 36, 0.5, LINE);
    }
    rule(doc, y, 0.5, LINE);
    write(doc, `Confidential  |  Generated ${info.generatedAt}`, { x: PDF_MARGIN, y: y + 13, size: 7.5, colour: GREY });
    write(doc, `Page ${page} of ${pages}`, { x: right, y: y + 13, size: 7.5, colour: GREY, align: 'right' });
  }
}
