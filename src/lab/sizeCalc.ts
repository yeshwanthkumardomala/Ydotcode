// Rough "will it scan?" estimate. Provisional thresholds; validate on real phones.
import type { ResolvedLayout } from '../engine/layout';

export interface SizeEstimate {
  distanceCm: number;
  frameWidthPx: number;
  fieldWidthMm: number;
  pxPerMm: number;
  pitchPx: number;
  anchorPx: number;
  fits: boolean;
  verdict: 'good' | 'marginal' | 'too-small' | 'too-big';
}

export function estimateScan(layout: ResolvedLayout, distanceCm: number, frameWidthPx: number, hfovDeg = 65): SizeEstimate {
  const fieldWidthMm = 2 * distanceCm * 10 * Math.tan((hfovDeg * Math.PI) / 360);
  const pxPerMm = frameWidthPx / fieldWidthMm;
  const pitchPx = layout.pitchMm * pxPerMm;
  const anchorPx = layout.anchorMm * pxPerMm;
  const fits = layout.markerWidthMm <= fieldWidthMm * 0.85;
  let verdict: SizeEstimate['verdict'];
  if (!fits) verdict = 'too-big';
  else if (pitchPx >= 6 && anchorPx >= 6) verdict = 'good';
  else if (pitchPx >= 4.5 && anchorPx >= 4.5) verdict = 'marginal';
  else verdict = 'too-small';
  return { distanceCm, frameWidthPx, fieldWidthMm, pxPerMm, pitchPx, anchorPx, fits, verdict };
}

export interface FrameEstimate {
  distanceCm: number;
  frameWidthPx: number;
  cornerPx: number;
  codePx: number;
  verdict: SizeEstimate['verdict'];
}

/** Card-frame estimate: the whole card must fit in view, and the small code dots need a few pixels. */
export function estimateFrame(card: { widthMm: number; heightMm: number; cornerMm: number; codeMm: number }, distanceCm: number, frameWidthPx: number, hfovDeg = 65): FrameEstimate {
  const fieldW = 2 * distanceCm * 10 * Math.tan((hfovDeg * Math.PI) / 360);
  const pxPerMm = frameWidthPx / fieldW;
  const long = Math.max(card.widthMm, card.heightMm);
  const short = Math.min(card.widthMm, card.heightMm);
  const fits = long <= fieldW * 0.9 && short <= fieldW * 0.75 * 0.9;
  const cornerPx = card.cornerMm * pxPerMm;
  const codePx = card.codeMm * pxPerMm;
  const verdict = !fits ? 'too-big' : codePx >= 5 && cornerPx >= 8 ? 'good' : codePx >= 3.5 && cornerPx >= 6 ? 'marginal' : 'too-small';
  return { distanceCm, frameWidthPx, cornerPx, codePx, verdict };
}
