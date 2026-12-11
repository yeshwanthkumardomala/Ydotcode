// YDOTCODE VISION: staged, deterministic scanner (no AI). Runs identically in the browser worker,
// the Lab and the tests.
//
// Stages: grayscale (done by caller) -> adaptive threshold -> blob detection -> corner-dot search
//         -> perspective normalisation -> dot sampling -> Reed-Solomon decode -> reject or accept.

import { PROFILES, decodeCells, latticeCols, latticeRows, type Profile } from '../engine/protocol';
import { applyH, solveHomography, type Mat3 } from './homography';

export interface ScanOptions {
  windowDivisor: number; // threshold window = min(w, h) / windowDivisor
  darkRatio: number; // pixel is "ink" if below local mean * (1 - darkRatio)
  minDiff: number; // ...and at least this many grey levels darker than the local mean
  minBlobArea: number; // pixels
  maxBlobAreaFrac: number; // fraction of the frame
  topAnchors: number; // how many of the largest blobs are considered corner-dot candidates
  maxCandidates: number; // corner triples tried
  sampleRadiusRel: number; // sampling disc radius as a fraction of dot spacing
  minContrast: number; // grey levels between ink and paper
  armRatioTol: number; // tolerance on the label aspect ratio (perspective foreshortening)
}

export const DEFAULT_SCAN_OPTIONS: ScanOptions = {
  windowDivisor: 12,
  darkRatio: 0.15,
  minDiff: 12,
  minBlobArea: 6,
  maxBlobAreaFrac: 0.01,
  topAnchors: 12,
  maxCandidates: 8,
  sampleRadiusRel: 0.16,
  minContrast: 25,
  armRatioTol: 0.4,
};

export interface Blob {
  cx: number;
  cy: number;
  area: number;
  w: number;
  h: number;
}

export interface Quality {
  profileId: number;
  pitchPx: number;
  anchorPx: number;
  contrast: number;
  correctedBytes: number;
  parityBytes: number;
  usedAlignmentDot: boolean;
  warnings: string[];
}

export interface Debug {
  blobs: { x: number; y: number; r: number }[];
  anchors: [number, number][];
  quad: [number, number][] | null;
}

export type FailReason = 'no-dots' | 'no-anchors' | 'low-contrast' | 'unreadable';

export interface ScanResult {
  ok: boolean;
  id?: string;
  reason?: FailReason;
  quality?: Quality;
  debug: Debug;
  timings: { binarizeMs: number; blobsMs: number; locateMs: number; decodeMs: number; totalMs: number };
}

export class Scratch {
  w = 0;
  h = 0;
  gray = new Uint8Array(0);
  integral = new Uint32Array(0);
  bin = new Uint8Array(0);
  stack = new Int32Array(0);
  ensure(w: number, h: number): void {
    if (this.w === w && this.h === h) return;
    this.w = w;
    this.h = h;
    this.gray = new Uint8Array(w * h);
    this.integral = new Uint32Array((w + 1) * (h + 1));
    this.bin = new Uint8Array(w * h);
    this.stack = new Int32Array(w * h);
  }
}

const now = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export function rgbaToGray(rgba: ArrayLike<number>, out: Uint8Array): void {
  for (let i = 0, j = 0; j < out.length; i += 4, j++) {
    out[j] = (77 * rgba[i] + 150 * rgba[i + 1] + 29 * rgba[i + 2]) >> 8;
  }
}

export function binarize(s: Scratch, o: ScanOptions, scale: number): void {
  const { w, h, gray, integral, bin } = s;
  const W1 = w + 1;
  for (let y = 0; y < h; y++) {
    let row = 0;
    const yo = (y + 1) * W1;
    const po = y * W1;
    for (let x = 0; x < w; x++) {
      row += gray[y * w + x];
      integral[yo + x + 1] = integral[po + x + 1] + row;
    }
  }
  const r = Math.max(4, Math.round(((Math.min(w, h) / o.windowDivisor) * scale) / 2));
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(h - 1, y + r);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(w - 1, x + r);
      const sum = integral[(y1 + 1) * W1 + x1 + 1] - integral[y0 * W1 + x1 + 1] - integral[(y1 + 1) * W1 + x0] + integral[y0 * W1 + x0];
      const mean = sum / ((x1 - x0 + 1) * (y1 - y0 + 1));
      const g = gray[y * w + x];
      bin[y * w + x] = g < mean * (1 - o.darkRatio) && mean - g > o.minDiff ? 1 : 0;
    }
  }
}

export function findBlobs(s: Scratch, o: ScanOptions, maxFill = 0.97): Blob[] {
  const { w, h, bin, stack } = s;
  const maxArea = Math.max(50, o.maxBlobAreaFrac * w * h);
  const blobs: Blob[] = [];
  for (let start = 0; start < w * h; start++) {
    if (bin[start] !== 1) continue;
    let sp = 0;
    stack[sp++] = start;
    bin[start] = 2;
    let area = 0;
    let sx = 0;
    let sy = 0;
    let minx = w;
    let maxx = 0;
    let miny = h;
    let maxy = 0;
    while (sp > 0) {
      const p = stack[--sp];
      const y = (p / w) | 0;
      const x = p - y * w;
      area++;
      sx += x;
      sy += y;
      if (x < minx) minx = x;
      if (x > maxx) maxx = x;
      if (y < miny) miny = y;
      if (y > maxy) maxy = y;
      if (x > 0 && bin[p - 1] === 1) {
        bin[p - 1] = 2;
        stack[sp++] = p - 1;
      }
      if (x < w - 1 && bin[p + 1] === 1) {
        bin[p + 1] = 2;
        stack[sp++] = p + 1;
      }
      if (y > 0 && bin[p - w] === 1) {
        bin[p - w] = 2;
        stack[sp++] = p - w;
      }
      if (y < h - 1 && bin[p + w] === 1) {
        bin[p + w] = 2;
        stack[sp++] = p + w;
      }
    }
    if (area < o.minBlobArea || area > maxArea) continue;
    const bw = maxx - minx + 1;
    const bh = maxy - miny + 1;
    if (bw < 2 || bh < 2) continue;
    const fill = area / (bw * bh);
    const aspect = bw / bh;
    if (fill < 0.45 || fill > maxFill || aspect < 0.5 || aspect > 2) continue;
    blobs.push({ cx: sx / area, cy: sy / area, area, w: bw, h: bh });
  }
  return blobs;
}

interface Candidate {
  V: Blob;
  A: Blob; // end of the horizontal (u) arm
  B: Blob; // end of the vertical (v) arm
  score: number;
}

function findCandidates(blobs: Blob[], o: ScanOptions): Candidate[] {
  const top = blobs
    .slice()
    .sort((a, b) => b.area - a.area)
    .slice(0, o.topAnchors);
  const out: Candidate[] = [];
  for (let vi = 0; vi < top.length; vi++) {
    for (let i = 0; i < top.length; i++) {
      if (i === vi) continue;
      for (let j = i + 1; j < top.length; j++) {
        if (j === vi) continue;
        const V = top[vi];
        const P = top[i];
        const Q = top[j];
        const amin = Math.min(V.area, P.area, Q.area);
        const amax = Math.max(V.area, P.area, Q.area);
        if (amin / amax < 0.45) continue;
        const px = P.cx - V.cx;
        const py = P.cy - V.cy;
        const qx = Q.cx - V.cx;
        const qy = Q.cy - V.cy;
        const lp = Math.hypot(px, py);
        const lq = Math.hypot(qx, qy);
        if (lp < 10 || lq < 10) continue;
        const cos = (px * qx + py * qy) / (lp * lq);
        if (Math.abs(cos) > 0.5) continue;
        const cross = px * qy - py * qx;
        const [A, B] = cross > 0 ? [P, Q] : [Q, P];
        // Data dots also form right angles on the grid, so prefer triples of the LARGEST dots.
        const areaMean = (V.area + P.area + Q.area) / 3;
        out.push({ V, A, B, score: (1 - Math.abs(cos)) * (amin / amax) * areaMean });
      }
    }
  }
  return out.sort((a, b) => b.score - a.score).slice(0, o.maxCandidates);
}

function sampleBilinear(g: Uint8Array, w: number, h: number, x: number, y: number): number {
  if (x < 0 || y < 0 || x > w - 1.001 || y > h - 1.001) return NaN;
  const x0 = x | 0;
  const y0 = y | 0;
  const fx = x - x0;
  const fy = y - y0;
  const i = y0 * w + x0;
  return g[i] * (1 - fx) * (1 - fy) + g[i + 1] * fx * (1 - fy) + g[i + w] * (1 - fx) * fy + g[i + w + 1] * fx * fy;
}

export function sampleDisk(g: Uint8Array, w: number, h: number, x: number, y: number, rho: number): number {
  const v = [
    sampleBilinear(g, w, h, x, y),
    sampleBilinear(g, w, h, x + rho, y),
    sampleBilinear(g, w, h, x - rho, y),
    sampleBilinear(g, w, h, x, y + rho),
    sampleBilinear(g, w, h, x, y - rho),
  ];
  let sum = 0;
  for (const t of v) {
    if (Number.isNaN(t)) return NaN;
    sum += t;
  }
  return sum / 5;
}

/** Optional diagnostic hook used by the Lab and tests. Not used in normal scanning. */
export const scanTrace: { fn: ((e: { profileId: number; cells: Uint8Array; alignFound: boolean; pitchPx: number }) => void) | null } = { fn: null };

const median = (a: number[]): number => {
  const s = a.slice().sort((x, y) => x - y);
  return s[(s.length - 1) >> 1];
};

interface DecodeAttempt {
  id?: string;
  lowContrast?: boolean;
  quality?: Omit<Quality, 'usedAlignmentDot' | 'warnings' | 'anchorPx'>;
}

function tryProfile(s: Scratch, H: Mat3, p: Profile, o: ScanOptions, alignFound = true): DecodeAttempt {
  const { gray, w, h } = s;
  const C = latticeCols(p);
  const R = latticeRows(p);
  const node = (i: number, j: number) => applyH(H, i / (C - 1), j / (R - 1));
  const [x1, y1] = node(1, 1);
  const [x2, y2] = node(2, 1);
  const [x3, y3] = node(1, 2);
  const pitchPx = (Math.hypot(x2 - x1, y2 - y1) + Math.hypot(x3 - x1, y3 - y1)) / 2;
  if (!(pitchPx > 1.2)) return {};
  const rho = Math.max(0.6, o.sampleRadiusRel * pitchPx);

  const darkVals: number[] = [];
  for (const [i, j] of [[0, 0], [C - 1, 0], [0, R - 1]]) {
    const [x, y] = node(i, j);
    const v = sampleDisk(gray, w, h, x, y, rho);
    if (Number.isNaN(v)) return {};
    darkVals.push(v);
  }
  const lightVals: number[] = [];
  for (let j = 1; j <= R - 2; j += 2) {
    for (let i = 1; i <= C - 3; i += 2) {
      const [x, y] = node(i + 0.5, j);
      const v = sampleDisk(gray, w, h, x, y, rho);
      if (!Number.isNaN(v)) lightVals.push(v);
    }
  }
  if (lightVals.length < 6) return {};
  const dark = median(darkVals);
  const light = median(lightVals);
  const contrast = light - dark;
  if (contrast < o.minContrast) return { lowContrast: true };

  const raw = new Float64Array(p.dataCols * p.dataRows);
  for (let r = 0; r < p.dataRows; r++) {
    for (let c = 0; c < p.dataCols; c++) {
      const [x, y] = node(c + 1, r + 1);
      const v = sampleDisk(gray, w, h, x, y, rho);
      if (Number.isNaN(v)) return {};
      raw[r * p.dataCols + c] = v;
    }
  }
  const mid = (dark + light) / 2;
  if (scanTrace.fn) {
    const c0 = new Uint8Array(raw.length);
    for (let k = 0; k < raw.length; k++) c0[k] = raw[k] < mid ? 1 : 0;
    scanTrace.fn({ profileId: p.id, cells: c0, alignFound, pitchPx });
  }
  for (const shift of [0, 0.12, -0.12, 0.22, -0.22]) {
    const thr = mid + shift * contrast;
    const cells = new Uint8Array(raw.length);
    for (let k = 0; k < raw.length; k++) cells[k] = raw[k] < thr ? 1 : 0;
    const dec = decodeCells(cells, p.id);
    if (dec) {
      return {
        id: dec.id,
        quality: {
          profileId: p.id,
          pitchPx,
          contrast,
          correctedBytes: dec.correctedBytes,
          parityBytes: dec.parityBytes,
        },
      };
    }
  }
  return {};
}

function scanPass(s: Scratch, o: ScanOptions, scale: number, t: ScanResult['timings']): ScanResult | { fail: FailReason; debug: Debug } {
  const t0 = now();
  binarize(s, o, scale);
  const t1 = now();
  const blobs = findBlobs(s, o);
  const t2 = now();
  t.binarizeMs += t1 - t0;
  t.blobsMs += t2 - t1;
  const debug: Debug = {
    blobs: blobs.slice(0, 400).map((b) => ({ x: b.cx, y: b.cy, r: Math.sqrt(b.area / Math.PI) })),
    anchors: [],
    quad: null,
  };
  if (blobs.length < 5) return { fail: 'no-dots', debug };

  const t3 = now();
  const cands = findCandidates(blobs, o);
  t.locateMs += now() - t3;
  if (cands.length === 0) return { fail: 'no-anchors', debug };

  let sawLowContrast = false;
  const t4 = now();
  for (const cand of cands) {
    const { V, A, B } = cand;
    const lenA = Math.hypot(A.cx - V.cx, A.cy - V.cy);
    const lenB = Math.hypot(B.cx - V.cx, B.cy - V.cy);
    const ratio = lenA / lenB;
    const avgAnchorArea = (V.area + A.area + B.area) / 3;
    const anchorPx = 2 * Math.sqrt(avgAnchorArea / Math.PI);

    const profiles = PROFILES.map((p) => ({ p, exp: (latticeCols(p) - 1) / (latticeRows(p) - 1) }))
      .filter((e) => Math.abs(ratio / e.exp - 1) <= o.armRatioTol)
      .sort((a, b) => Math.abs(ratio / a.exp - 1) - Math.abs(ratio / b.exp - 1));

    for (const { p } of profiles) {
      const C = latticeCols(p);
      const R = latticeRows(p);
      const predX = A.cx + B.cx - V.cx;
      const predY = A.cy + B.cy - V.cy;
      const pitchGuess = (lenA / (C - 1) + lenB / (R - 1)) / 2;
      let align: Blob | null = null;
      let best = pitchGuess * 1.0;
      for (const b of blobs) {
        if (b === V || b === A || b === B) continue;
        if (b.area < avgAnchorArea * 0.15 || b.area > avgAnchorArea * 1.3) continue;
        const d = Math.hypot(b.cx - predX, b.cy - predY);
        if (d < best) {
          best = d;
          align = b;
        }
      }
      const corner = align ? [align.cx, align.cy] : [predX, predY];
      const H = solveHomography(
        [[0, 0], [1, 0], [0, 1], [1, 1]],
        [[V.cx, V.cy], [A.cx, A.cy], [B.cx, B.cy], corner],
      );
      if (!H) continue;
      const att = tryProfile(s, H, p, o, !!align);
      if (att.lowContrast) sawLowContrast = true;
      if (att.id && att.quality) {
        const warnings: string[] = [];
        if (att.quality.pitchPx < 3.5) warnings.push('Dots are very small in the image. Move closer or use bigger dots.');
        if (att.quality.contrast < 60) warnings.push('Low contrast. Improve the lighting or print darker.');
        if (att.quality.correctedBytes > 0) warnings.push(`Read with ${att.quality.correctedBytes} corrected byte(s). Image quality is marginal.`);
        if (!align) warnings.push('Bottom-right dot not found. Perspective is estimated, so reliability is lower.');
        debug.anchors = [[V.cx, V.cy], [A.cx, A.cy], [B.cx, B.cy]];
        debug.quad = [[V.cx, V.cy], [A.cx, A.cy], corner as [number, number], [B.cx, B.cy]];
        t.decodeMs += now() - t4;
        return {
          ok: true,
          id: att.id,
          quality: { ...att.quality, anchorPx, usedAlignmentDot: !!align, warnings },
          debug,
          timings: t,
        };
      }
    }
    if (debug.anchors.length === 0) debug.anchors = [[V.cx, V.cy], [A.cx, A.cy], [B.cx, B.cy]];
  }
  t.decodeMs += now() - t4;
  return { fail: sawLowContrast ? 'low-contrast' : 'unreadable', debug };
}

/** Scan a grayscale frame that has already been copied into scratch.gray. */
export function scanScratch(s: Scratch, opts: Partial<ScanOptions> = {}): ScanResult {
  const o = { ...DEFAULT_SCAN_OPTIONS, ...opts };
  const timings = { binarizeMs: 0, blobsMs: 0, locateMs: 0, decodeMs: 0, totalMs: 0 };
  const t0 = now();
  let last: { fail: FailReason; debug: Debug } = { fail: 'no-dots', debug: { blobs: [], anchors: [], quad: null } };
  for (const scale of [1, 2]) {
    const res = scanPass(s, o, scale, timings);
    if ('ok' in res) {
      res.timings.totalMs = now() - t0;
      return res;
    }
    last = res;
    // A larger threshold window helps when the dots fill much of the frame.
    if (res.fail === 'no-dots') break;
  }
  timings.totalMs = now() - t0;
  return { ok: false, reason: last.fail, debug: last.debug, timings };
}

/** Convenience wrapper: scan a grayscale buffer, optionally restricted to a region of interest. */
export function scanGray(
  gray: Uint8Array,
  w: number,
  h: number,
  scratch: Scratch,
  opts: Partial<ScanOptions> = {},
  roi?: { x: number; y: number; w: number; h: number },
): ScanResult {
  if (!roi) {
    scratch.ensure(w, h);
    scratch.gray.set(gray.subarray(0, w * h));
    return scanScratch(scratch, opts);
  }
  const x0 = Math.max(0, Math.floor(roi.x));
  const y0 = Math.max(0, Math.floor(roi.y));
  const rw = Math.min(w - x0, Math.ceil(roi.w));
  const rh = Math.min(h - y0, Math.ceil(roi.h));
  scratch.ensure(rw, rh);
  for (let y = 0; y < rh; y++) scratch.gray.set(gray.subarray((y0 + y) * w + x0, (y0 + y) * w + x0 + rw), y * rw);
  const res = scanScratch(scratch, opts);
  const shift = (p: [number, number]): [number, number] => [p[0] + x0, p[1] + y0];
  res.debug.blobs = res.debug.blobs.map((b) => ({ ...b, x: b.x + x0, y: b.y + y0 }));
  res.debug.anchors = res.debug.anchors.map(shift);
  if (res.debug.quad) res.debug.quad = res.debug.quad.map(shift);
  return res;
}

export function scanRgba(
  rgba: ArrayLike<number>,
  w: number,
  h: number,
  scratch: Scratch,
  opts: Partial<ScanOptions> = {},
): ScanResult {
  scratch.ensure(w, h);
  rgbaToGray(rgba, scratch.gray);
  return scanScratch(scratch, opts);
}
