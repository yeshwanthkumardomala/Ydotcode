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
