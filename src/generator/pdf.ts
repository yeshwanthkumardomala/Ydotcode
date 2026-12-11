import { buildDots, type LabelSettings } from '../engine/layout';
import { formatId } from '../engine/id';

type Doc = import('jspdf').jsPDF;

function drawLabel(doc: Doc, s: LabelSettings, ox: number, oy: number): void {
  const { dots } = buildDots(s);
  doc.setFillColor(0, 0, 0);
  for (const d of dots) doc.circle(ox + d.x, oy + d.y, d.d / 2, 'F');
  if (s.outline) {
    doc.setDrawColor(176, 176, 176);
    doc.setLineWidth(0.15);
    doc.rect(ox, oy, s.widthMm, s.heightMm, 'S');
  }
}

async function newDoc(w: number, h: number): Promise<Doc> {
  const { jsPDF } = await import('jspdf');
  return new jsPDF({ orientation: w >= h ? 'landscape' : 'portrait', unit: 'mm', format: [w, h] });
}

/** PDF whose page is exactly the label size. For label printers or custom paper sizes. */
export async function labelPdf(s: LabelSettings): Promise<Uint8Array> {
  const doc = await newDoc(s.widthMm, s.heightMm);
  drawLabel(doc, s, 0, 0);
  return new Uint8Array(doc.output('arraybuffer'));
}

/** A4 sheet for a normal printer: the label at true size plus a 100 mm scale bar to check printer scaling. */
export async function a4SheetPdf(s: LabelSettings): Promise<Uint8Array> {
  const doc = await newDoc(210, 297);
  const ox = 20;
  const oy = 25;
  drawLabel(doc, s, ox, oy);
  doc.setTextColor(0, 0, 0);
  doc.setFontSize(10);
  doc.text(`YDOTCODE label  ${formatId(s.id)}   ${s.widthMm} x ${s.heightMm} mm`, ox, oy - 6);
  const barY = oy + s.heightMm + 20;
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.3);
  doc.line(ox, barY, ox + 100, barY);
  for (let i = 0; i <= 10; i++) doc.line(ox + i * 10, barY - (i % 5 === 0 ? 3 : 2), ox + i * 10, barY);
  doc.setFontSize(9);
  doc.text('Scale check: print at 100% / actual size (no "fit to page"). This bar must measure 100 mm.', ox, barY + 7);
  doc.text('Cut along the grey outline.', ox, barY + 12);
  return new Uint8Array(doc.output('arraybuffer'));
}
