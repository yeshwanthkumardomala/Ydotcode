import { encodeCells, getProfile, latticeCols, latticeRows } from './protocol';

/** Everything the editor lets you change. null = automatic. All sizes in millimetres. */
export interface LabelSettings {
  widthMm: number;
  heightMm: number;
  profileId: number;
  id: string;
  quietMm: number;
  pitchMm: number | null; // spacing between dot centres
  dotMm: number | null; // data dot diameter
  anchorMm: number | null; // large corner dots
  alignMm: number | null; // small bottom-right dot
  outline: boolean; // thin cut-guide outline around the label
}

export const DEFAULT_SETTINGS: LabelSettings = {
  widthMm: 50,
  heightMm: 30,
  profileId: 0,
  id: '',
  quietMm: 2.5,
  pitchMm: null,
  dotMm: null,
  anchorMm: null,
  alignMm: null,
  outline: true,
};

export interface ResolvedLayout {
  pitchMm: number;
  dotMm: number;
  anchorMm: number;
  alignMm: number;
  markerWidthMm: number;
  markerHeightMm: number;
  warnings: string[];
}

export interface Dot {
  x: number;
  y: number;
  d: number;
  kind: 'anchor' | 'align' | 'data';
}

export function resolveLayout(s: LabelSettings): ResolvedLayout {
  const p = getProfile(s.profileId);
  const C = latticeCols(p);
  const R = latticeRows(p);
  const autoPitch = Math.min((s.widthMm - 2 * s.quietMm) / C, (s.heightMm - 2 * s.quietMm) / R);
  const pitchMm = s.pitchMm ?? Math.max(autoPitch, 0.1);
  const dotMm = s.dotMm ?? 0.6 * pitchMm;
  const anchorMm = s.anchorMm ?? 1.0 * pitchMm;
  const alignMm = s.alignMm ?? 0.7 * pitchMm;
  const markerWidthMm = (C - 1) * pitchMm + anchorMm;
  const markerHeightMm = (R - 1) * pitchMm + anchorMm;

  const warnings: string[] = [];
  if (markerWidthMm + 2 * s.quietMm > s.widthMm + 1e-6 || markerHeightMm + 2 * s.quietMm > s.heightMm + 1e-6) {
    warnings.push('The marker does not fit inside the label with the chosen margin. Reduce spacing or margin, or use a bigger label.');
  }
  if (dotMm < 0.35 * pitchMm) warnings.push('Dots are smaller than 35% of the spacing. The scanner may miss them.');
  if (dotMm > 0.85 * pitchMm) warnings.push('Dots are larger than 85% of the spacing. Neighbouring dots may merge.');
  if (anchorMm < 1.3 * dotMm) warnings.push('Corner dots should be clearly larger than data dots (at least 1.3 times).');
  if (alignMm >= anchorMm) warnings.push('The small bottom-right dot should be smaller than the corner dots.');
  if (dotMm < 0.4) warnings.push('Dots under 0.4 mm may not print cleanly on a normal printer.');
  return { pitchMm, dotMm, anchorMm, alignMm, markerWidthMm, markerHeightMm, warnings };
}

export function buildDots(s: LabelSettings): { dots: Dot[]; layout: ResolvedLayout } {
  const layout = resolveLayout(s);
  const p = getProfile(s.profileId);
  const C = latticeCols(p);
  const R = latticeRows(p);
  const cells = encodeCells(s.id, s.profileId);
  const cx = s.widthMm / 2;
  const cy = s.heightMm / 2;
  const at = (i: number, j: number) => ({
    x: cx + (i - (C - 1) / 2) * layout.pitchMm,
    y: cy + (j - (R - 1) / 2) * layout.pitchMm,
  });
  const dots: Dot[] = [];
  dots.push({ ...at(0, 0), d: layout.anchorMm, kind: 'anchor' });
  dots.push({ ...at(C - 1, 0), d: layout.anchorMm, kind: 'anchor' });
  dots.push({ ...at(0, R - 1), d: layout.anchorMm, kind: 'anchor' });
  dots.push({ ...at(C - 1, R - 1), d: layout.alignMm, kind: 'align' });
  for (let r = 0; r < p.dataRows; r++) {
    for (let c = 0; c < p.dataCols; c++) {
      if (cells[r * p.dataCols + c]) dots.push({ ...at(c + 1, r + 1), d: layout.dotMm, kind: 'data' });
    }
  }
  return { dots, layout };
}

/** Positions of every data node (for the hand-draw template). */
export function dataNodes(s: LabelSettings): { x: number; y: number; filled: boolean }[] {
  const layout = resolveLayout(s);
  const p = getProfile(s.profileId);
  const C = latticeCols(p);
  const R = latticeRows(p);
  const cells = encodeCells(s.id, s.profileId);
  const out: { x: number; y: number; filled: boolean }[] = [];
  for (let r = 0; r < p.dataRows; r++) {
    for (let c = 0; c < p.dataCols; c++) {
      out.push({
        x: s.widthMm / 2 + (c + 1 - (C - 1) / 2) * layout.pitchMm,
        y: s.heightMm / 2 + (r + 1 - (R - 1) / 2) * layout.pitchMm,
        filled: cells[r * p.dataCols + c] === 1,
      });
    }
  }
  return out;
}
