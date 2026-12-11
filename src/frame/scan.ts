import { DEFAULT_SCAN_OPTIONS, Scratch, binarize, findBlobs, rgbaToGray, sampleDisk, type Blob, type Debug, type ScanOptions } from '../vision/scan';
import { applyH, solveHomography } from '../vision/homography';
import { LAYOUTS, LAYOUT_IDS, SLOTS, decodeSlots, slotPositions, type LayoutId } from './protocol';

export type FrameFail = 'no-dots' | 'no-corners' | 'low-contrast' | 'unreadable';

export interface FrameQuality {
  /** true when the number has a weak check (1-2 code dots): confirm with repeated reads. */
  weak: boolean;
  cornerPx: number;
  codePx: number;
  codeDots: number;
  contrast: number;
  layout: LayoutId;
  warnings: string[];
}

export interface FrameResult {
  ok: boolean;
  number?: number;
  reason?: FrameFail;
  quality?: FrameQuality;
  debug: Debug;
  timings: { totalMs: number };
}

export const frameTrace: { log: string[] | null } = { log: null };
const T = (m: string): void => { frameTrace.log?.push(m); };
const now = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const cross = (ax: number, ay: number, bx: number, by: number): number => ax * by - ay * bx;
const median = (a: number[]): number => {
  const s = a.slice().sort((x, y) => x - y);
  return s[(s.length - 1) >> 1];
};

const roundish = (b: Blob): boolean => {
  const fill = b.area / Math.max(1, b.w * b.h);
  const asp = b.w / Math.max(1, b.h);
  return fill >= 0.45 && asp >= 0.6 && asp <= 1.67;
};

function* triples<T>(a: T[]): Generator<[T, T, T]> {
  for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) for (let k = j + 1; k < a.length; k++) yield [a[i], a[j], a[k]];
}

interface Found {
  number: number;
  quality: FrameQuality;
  quad: [number, number][];
}

function tryQuad(s: Scratch, tl: Blob, others: [Blob, Blob, Blob], o: ScanOptions, all: Blob[], minK: number): Found | 'low-contrast' | null {
  const [p, q, r] = others;
  let far = p;
  for (const t of others) if (Math.hypot(t.cx - tl.cx, t.cy - tl.cy) > Math.hypot(far.cx - tl.cx, far.cy - tl.cy)) far = t;
  const rest = others.filter((t) => t !== far);
  void p; void q; void r;
  let tr = rest[0];
  let bl = rest[1];
  if (cross(tr.cx - tl.cx, tr.cy - tl.cy, bl.cx - tl.cx, bl.cy - tl.cy) < 0) [tr, bl] = [bl, tr];
  const pts: [number, number][] = [[tl.cx, tl.cy], [tr.cx, tr.cy], [far.cx, far.cy], [bl.cx, bl.cy]];
  // convex, clockwise
  for (let i = 0; i < 4; i++) {
    const a = pts[i], b = pts[(i + 1) % 4], c = pts[(i + 2) % 4];
    if (cross(b[0] - a[0], b[1] - a[1], c[0] - b[0], c[1] - b[1]) <= 0) { T('nonconvex'); return null; }
  }
  const cornerPx = 2 * Math.sqrt((others[0].area + others[1].area + others[2].area) / 3 / Math.PI);
  const minEdge = Math.min(...pts.map((a, i) => Math.hypot(pts[(i + 1) % 4][0] - a[0], pts[(i + 1) % 4][1] - a[1])));
  if (minEdge < cornerPx * 4) { T('minEdge'); return null; }
  const e = pts.map((a, i) => Math.hypot(pts[(i + 1) % 4][0] - a[0], pts[(i + 1) % 4][1] - a[1]));
  const opp = (x: number, y: number): number => Math.max(x, y) / Math.max(1e-6, Math.min(x, y));
  if (opp(e[0], e[2]) > 2.2 || opp(e[1], e[3]) > 2.2 || opp(e[0], e[1]) > 3.2) { T('implausible shape'); return null; }
  const H = solveHomography([[0, 0], [1, 0], [1, 1], [0, 1]], pts);
  if (!H) return null;
  const { gray, w, h } = s;
  const rho = Math.max(0.6, cornerPx * 0.12);
  const dark = median(pts.map(([x, y]) => sampleDisk(gray, w, h, x, y, rho)));
  if (!Number.isFinite(dark)) return null;

  for (const layout of LAYOUT_IDS) {
    const slots = slotPositions(layout);
    const px = slots.map((sl) => applyH(H, sl.u, sl.v));
    // Background reference: points halfway between neighbouring dots along each edge (corners included).
    const ref: number[] = [];
    const counts = LAYOUTS[layout];
    const corners: [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1]];
    let si = 0;
    for (let e = 0; e < 4; e++) {
      const pts2: [number, number][] = [corners[e]];
      for (let j = 0; j < counts[e]; j++, si++) pts2.push([slots[si].u, slots[si].v]);
      pts2.push(corners[(e + 1) % 4]);
      for (let j = 0; j + 1 < pts2.length; j++) {
        const [x, y] = applyH(H, (pts2[j][0] + pts2[j + 1][0]) / 2, (pts2[j][1] + pts2[j + 1][1]) / 2);
        const v = sampleDisk(gray, w, h, x, y, rho);
        if (Number.isFinite(v)) ref.push(v);
      }
    }
    if (ref.length < 8) continue;
    const light = median(ref);
    const contrast = light - dark;
    if (contrast < o.minContrast) return 'low-contrast';
    const hi = light - 0.25 * contrast; // clearly background above this
    // The frame line between dots must be clean paper. Artwork or other dots on it means this is not our frame.
    if (ref.filter((v) => v < hi).length > ref.length * 0.12) { T(`${layout}: frame line not clean`); continue; }
    const lo = light - 0.65 * contrast; // clearly dark below this
    const flags: boolean[] = [];
    let ambiguous = false;
    for (let i = 0; i < SLOTS; i++) {
      const v = sampleDisk(gray, w, h, px[i][0], px[i][1], rho);
      if (!Number.isFinite(v)) { ambiguous = true; break; }
      if (v < lo) flags.push(true);
      else if (v > hi) flags.push(false);
      else { ambiguous = true; break; }
    }
    if (ambiguous) { T(`${layout}: ambiguous`); continue; }
    const dec = decodeSlots(flags);
    if (dec && dec.k < minK) { T(`${layout}: only ${dec.k} code dots`); continue; }
    if (!dec) { T(`${layout}: decode failed ${flags.map((f) => (f ? 1 : 0)).join('')}`); continue; }
    // Every filled slot needs a real dot centred on it, clearly smaller than the corner dots and
    // similar in size to the other code dots. Anything else is clutter that happens to line up.
    const minCorner = Math.min(others[0].area, others[1].area, others[2].area);
    let sizeOk = true;
    const codeAreas: number[] = [];
    for (let i = 0; i < SLOTS && sizeOk; i++) {
      if (!flags[i]) continue;
      let best: Blob | null = null;
      let bd = Infinity;
      for (const b of all) {
        const d = Math.hypot(b.cx - px[i][0], b.cy - px[i][1]);
        if (d < bd) { bd = d; best = b; }
      }
      if (!best || bd > cornerPx * 0.3 || best.area > minCorner * 1.5 || best.area < minCorner * 0.04) { sizeOk = false; break; }
      codeAreas.push(best.area);
    }
    if (sizeOk && codeAreas.length > 1 && Math.max(...codeAreas) / Math.min(...codeAreas) > 3) sizeOk = false;
    if (!sizeOk) { T(`${layout}: code dot bigger than corner`); continue; }
    const warnings: string[] = [];
    if (cornerPx < 8) warnings.push('Corner dots are small in the image. Move closer.');
    if (contrast < 60) warnings.push('Low contrast. Add light or use darker ink.');
    // Estimate code dot size from the slot samples is unreliable; report corner size only.
    return { number: dec.number, quality: { weak: dec.k < 3, cornerPx, codePx: 0, codeDots: dec.k, contrast, layout, warnings }, quad: pts };
  }
  return null;
}

export interface FrameScanOptions {
  /** Fewest code dots to accept. 1-2 dots have a very weak check and can be confused with clutter. */
  minCodeDots: number;
}
export const DEFAULT_FRAME_SCAN: FrameScanOptions = { minCodeDots: 3 };

export function scanFrameScratch(s: Scratch, opts: Partial<ScanOptions> = {}, fo: Partial<FrameScanOptions> = {}): FrameResult {
  const frameOpts = { ...DEFAULT_FRAME_SCAN, ...fo };
  const t0 = now();
  const o: ScanOptions = { ...DEFAULT_SCAN_OPTIONS, maxBlobAreaFrac: 0.03, minBlobArea: 8, ...opts };
  let debug: Debug = { blobs: [], anchors: [], quad: null };
  let reason: FrameFail = 'no-dots';
  let best: Found | null = null;
  outer: for (const scale of [1, 2]) {
    if (best) break;
    binarize(s, o, scale);
    const blobs = findBlobs(s, o, 1.01);
    debug = { blobs: blobs.slice(0, 300).map((b) => ({ x: b.cx, y: b.cy, r: Math.sqrt(b.area / Math.PI) })), anchors: [], quad: null };
    if (blobs.length < 4) continue;
    const good = blobs.filter(roundish).sort((a, b) => b.area - a.area).slice(0, 16);
    if (good.length < 4) { reason = 'no-corners'; continue; }
    reason = 'no-corners';
    for (const tl of good) {
      const cand = good.filter((b) => b !== tl && b.area <= tl.area / 1.2 && b.area >= tl.area / 4.5);
      if (cand.length < 3) continue;
      for (const tri of triples(cand.slice(0, 10))) {
        const areas = tri.map((b) => b.area);
        if (Math.max(...areas) / Math.min(...areas) > 2.6) continue;
        const res = tryQuad(s, tl, tri, o, blobs, frameOpts.minCodeDots);
        if (res === 'low-contrast') { reason = 'low-contrast'; continue; }
        if (!res) { if (reason === 'no-corners') reason = 'unreadable'; continue; }
        // Keep the candidate with the most code dots: its check is the strongest evidence.
        if (!best || res.quality.codeDots > best.quality.codeDots) best = res;
        if (res.quality.codeDots >= 5) break outer;
      }
    }
  }
  if (best) {
    const b: Found = best;
    debug.anchors = b.quad;
    debug.quad = b.quad;
    return { ok: true, number: b.number, quality: b.quality, debug, timings: { totalMs: now() - t0 } };
  }
  return { ok: false, reason, debug, timings: { totalMs: now() - t0 } };
}

export function scanFrameRgba(rgba: ArrayLike<number>, w: number, h: number, scratch: Scratch, opts: Partial<ScanOptions> = {}): FrameResult {
  scratch.ensure(w, h);
  rgbaToGray(rgba, scratch.gray);
  return scanFrameScratch(scratch, opts);
}
