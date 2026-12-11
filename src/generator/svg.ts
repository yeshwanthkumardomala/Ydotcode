import { buildDots, dataNodes, resolveLayout, type LabelSettings } from '../engine/layout';

const f = (n: number): string => n.toFixed(3);

function frame(s: LabelSettings, body: string): string {
  const { widthMm: w, heightMm: h } = s;
  const outline = s.outline
    ? `<rect x="0.075" y="0.075" width="${f(w - 0.15)}" height="${f(h - 0.15)}" fill="none" stroke="#b0b0b0" stroke-width="0.15"/>`
    : '';
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${f(w)}mm" height="${f(h)}mm" viewBox="0 0 ${f(w)} ${f(h)}">` +
    `<rect width="${f(w)}" height="${f(h)}" fill="#ffffff"/>${outline}${body}</svg>`
  );
}

/** Print-ready label at true physical size (1 SVG unit = 1 mm). */
export function labelSvg(s: LabelSettings): string {
  const { dots } = buildDots(s);
  const body = dots.map((d) => `<circle cx="${f(d.x)}" cy="${f(d.y)}" r="${f(d.d / 2)}" fill="#000000"/>`).join('');
  return frame(s, body);
}

/**
 * Hand-draw template: corner dots are printed solid; each data dot is a faint grey
 * target to trace over with a dark pen. Empty positions get a tiny tick so you can see the grid.
 */
export function handDrawSvg(s: LabelSettings): string {
  const layout = resolveLayout(s);
  const { dots } = buildDots(s);
  const solid = dots
    .filter((d) => d.kind !== 'data')
    .map((d) => `<circle cx="${f(d.x)}" cy="${f(d.y)}" r="${f(d.d / 2)}" fill="#000000"/>`)
    .join('');
  const guide = dataNodes(s)
    .map((n) =>
      n.filled
        ? `<circle cx="${f(n.x)}" cy="${f(n.y)}" r="${f(layout.dotMm / 2)}" fill="#d0d0d0"/>`
        : `<path d="M${f(n.x - 0.15)} ${f(n.y)}h0.3M${f(n.x)} ${f(n.y - 0.15)}v0.3" stroke="#e4e4e4" stroke-width="0.06"/>`,
    )
    .join('');
  return frame(s, guide + solid);
}
