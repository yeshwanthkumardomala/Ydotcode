import { SLOTS, capacity, encodeSlots, pickLayout, slotPositions, LAYOUTS, formatCard, type LayoutId } from './protocol';

export interface FrameSettings {
  widthMm: number;
  heightMm: number;
  marginMm: number; // card edge to the outside of the corner dots
  cornerMm: number; // size of the three normal corner dots
  tlScale: number; // top-left corner dot is this many times larger (marks orientation)
  codeMm: number; // size of the code dots
  shape: 'square' | 'round';
  ring: boolean; // white ring around two corners, for coloured cards (decoration only)
  ringMm: number;
  codeDots: number; // 1..6; total dots = 4 + codeDots
  number: number;
  outline: boolean;
}

export const DEFAULT_FRAME: FrameSettings = {
  widthMm: 85,
  heightMm: 55,
  marginMm: 3,
  cornerMm: 5,
  tlScale: 1.4,
  codeMm: 3,
  shape: 'square',
  ring: true,
  ringMm: 1,
  codeDots: 6,
  number: 482,
  outline: true,
};

export interface FrameDot {
  x: number; // centre, mm from card top-left
  y: number;
  size: number;
  kind: 'tl' | 'corner' | 'code';
}

export interface ResolvedFrame {
  dots: FrameDot[];
  corners: { x: number; y: number }[]; // TL, TR, BR, BL centres
  layout: LayoutId;
  slotsMm: { x: number; y: number }[];
  numberOk: boolean;
  maxNumber: number;
  checkBits: number;
  totalDots: number;
  warnings: string[];
}

export function resolveFrame(s: FrameSettings): ResolvedFrame {
  const tlSize = s.cornerMm * s.tlScale;
  const c = s.marginMm + tlSize / 2;
  const cw = s.widthMm - 2 * c;
  const ch = s.heightMm - 2 * c;
  const warnings: string[] = [];
  const corners = [
    { x: c, y: c },
    { x: s.widthMm - c, y: c },
    { x: s.widthMm - c, y: s.heightMm - c },
    { x: c, y: s.heightMm - c },
  ];
  const dots: FrameDot[] = corners.map((p, i) => ({ ...p, size: i === 0 ? tlSize : s.cornerMm, kind: i === 0 ? 'tl' : 'corner' }));
  const layout = pickLayout(Math.max(cw, 1), Math.max(ch, 1));
  const slotsMm = slotPositions(layout).map((p) => ({ x: c + p.u * cw, y: c + p.v * ch }));
  const k = Math.min(6, Math.max(1, Math.round(s.codeDots)));
  const cap = capacity(k);
  const flags = cw > 0 && ch > 0 ? encodeSlots(s.number, k) : null;
  if (flags) flags.forEach((f, i) => f && dots.push({ ...slotsMm[i], size: s.codeMm, kind: 'code' }));
  if (!flags) warnings.push(`Card number ${s.number} does not fit. With ${k} code dots the range is 0 to ${cap.maxNumber}.`);

  if (cw <= 0 || ch <= 0) warnings.push('The card is too small for these margins and corner dots.');
  else {
    const edges: [number, number][] = [
      [cw, LAYOUTS[layout][0]],
      [ch, LAYOUTS[layout][1]],
    ];
    const spacing = Math.min(...edges.map(([len, n]) => len / (n + 1)));
    if (spacing < s.codeMm * 2) warnings.push('Code slots are too close together for this dot size. Make code dots smaller or the card bigger.');
    if (spacing < tlSize / 2 + s.codeMm / 2 + s.codeMm * 0.5) warnings.push('Code dots sit too close to the corner dots.');
  }
  if (s.codeMm > s.cornerMm * 0.9) warnings.push('Code dots should be clearly smaller than corner dots, or the scanner may confuse them.');
  if (s.codeMm < s.cornerMm * 0.4) warnings.push('Code dots are very small next to the corner dots and will be harder to read.');
  if (s.tlScale < 1.25 || s.tlScale > 1.9) warnings.push('The top-left dot should be 1.25 to 1.9 times the other corner dots so the scanner can tell the card’s orientation.');
  if (s.codeMm < 0.8 || s.cornerMm < 1.5) warnings.push('Very small dots may not print cleanly on an office printer.');
  void SLOTS;
  return { dots, corners, layout, slotsMm, numberOk: !!flags, maxNumber: cap.maxNumber, checkBits: cap.checkBits, totalDots: 4 + k, warnings };
}

export const cardId = (n: number): string => `F${formatCard(n)}`;
