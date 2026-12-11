import { resolveFrame, type FrameSettings, type FrameDot } from './layout';
import { formatCard } from './protocol';

const f = (n: number): string => n.toFixed(3);

function shapeSvg(d: FrameDot, shape: FrameSettings['shape'], fill: string, grow = 0): string {
  const s = d.size + grow * 2;
  return shape === 'round'
    ? `<circle cx="${f(d.x)}" cy="${f(d.y)}" r="${f(s / 2)}" fill="${fill}"/>`
    : `<rect x="${f(d.x - s / 2)}" y="${f(d.y - s / 2)}" width="${f(s)}" height="${f(s)}" fill="${fill}"/>`;
}

/** True-size SVG (1 unit = 1 mm). `layerOnly` removes the white background so it can be laid over a card design. */
export function frameSvg(s: FrameSettings, layerOnly = false): string {
  const r = resolveFrame(s);
  let body = '';
  if (s.ring) r.dots.filter((d) => d.kind === 'tl' || (d.kind === 'corner' && d.x > s.widthMm / 2 && d.y > s.heightMm / 2)).forEach((d) => (body += shapeSvg(d, s.shape, '#ffffff', s.ringMm)));
  body += r.dots.map((d) => shapeSvg(d, s.shape, '#000000')).join('');
  const bg = layerOnly ? '' : `<rect width="${f(s.widthMm)}" height="${f(s.heightMm)}" fill="#ffffff"/>`;
  const outline = s.outline && !layerOnly ? `<rect x="0.075" y="0.075" width="${f(s.widthMm - 0.15)}" height="${f(s.heightMm - 0.15)}" fill="none" stroke="#b0b0b0" stroke-width="0.15"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${f(s.widthMm)}mm" height="${f(s.heightMm)}mm" viewBox="0 0 ${f(s.widthMm)} ${f(s.heightMm)}">${bg}${outline}${body}</svg>`;
}

/** PDF page = card size. Dots only (no ring), black on white. */
export async function framePdf(s: FrameSettings): Promise<Uint8Array> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: s.widthMm >= s.heightMm ? 'landscape' : 'portrait', unit: 'mm', format: [s.widthMm, s.heightMm] });
  const r = resolveFrame(s);
  doc.setFillColor(255, 255, 255);
  if (s.ring) for (const d of r.dots.filter((d) => d.kind === 'tl' || (d.kind === 'corner' && d.x > s.widthMm / 2 && d.y > s.heightMm / 2))) {
    const g = d.size + s.ringMm * 2;
    if (s.shape === 'round') doc.circle(d.x, d.y, g / 2, 'F');
    else doc.rect(d.x - g / 2, d.y - g / 2, g, g, 'F');
  }
  doc.setFillColor(0, 0, 0);
  for (const d of r.dots) {
    if (s.shape === 'round') doc.circle(d.x, d.y, d.size / 2, 'F');
    else doc.rect(d.x - d.size / 2, d.y - d.size / 2, d.size, d.size, 'F');
  }
  if (s.outline) {
    doc.setDrawColor(176, 176, 176);
    doc.setLineWidth(0.15);
    doc.rect(0, 0, s.widthMm, s.heightMm, 'S');
  }
  doc.setProperties({ title: `YDOTCODE card ${formatCard(s.number)}` });
  return new Uint8Array(doc.output('arraybuffer'));
}
