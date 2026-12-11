// YDOTCODE LAB: synthetic scene renderer + benchmark. Pure TypeScript, runs in browser and Node.
// Synthetic results are NOT a substitute for physical-camera tests.

import { encodeCells, getProfile, latticeCols, latticeRows } from '../engine/protocol';
import { randomId } from '../engine/id';
import { invert3, solveHomography } from '../vision/homography';
import { Scratch, scanScratch, type FailReason, type ScanOptions } from '../vision/scan';

export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function gauss(r: () => number): number {
  const u = Math.max(1e-9, r());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
}

export interface NodeDot {
  dx: number; // offset from the lattice node, in pitch units
  dy: number;
  r: number; // radius in pitch units
}

export interface MarkerModel {
  cols: number;
  rows: number;
  nodes: (NodeDot | null)[]; // row-major over the lattice
}

export interface ModelOptions {
  dotRel: number; // data dot diameter / pitch
  anchorRel: number;
  alignRel: number;
  jitter: number; // hand-drawn: std-dev of dot position, in pitch units
  sizeVar: number; // hand-drawn: +-fraction of dot radius
  seed: number;
}

export const DEFAULT_MODEL: ModelOptions = { dotRel: 0.6, anchorRel: 1.0, alignRel: 0.7, jitter: 0, sizeVar: 0, seed: 1 };

export function buildModel(id: string, profileId: number, opt: Partial<ModelOptions> = {}): MarkerModel {
  const o = { ...DEFAULT_MODEL, ...opt };
  const p = getProfile(profileId);
  const C = latticeCols(p);
  const R = latticeRows(p);
  const cells = encodeCells(id, profileId);
  const r = rng(o.seed);
  const nodes: (NodeDot | null)[] = new Array(C * R).fill(null);
  const put = (i: number, j: number, rel: number) => {
    const rad = (rel / 2) * (1 + (r() - 0.5) * 2 * o.sizeVar);
    nodes[j * C + i] = { dx: gauss(r) * o.jitter, dy: gauss(r) * o.jitter, r: rad };
  };
  put(0, 0, o.anchorRel);
  put(C - 1, 0, o.anchorRel);
  put(0, R - 1, o.anchorRel);
  put(C - 1, R - 1, o.alignRel);
  for (let j = 0; j < p.dataRows; j++) for (let i = 0; i < p.dataCols; i++) if (cells[j * p.dataCols + i]) put(i + 1, j + 1, o.dotRel);
  return { cols: C, rows: R, nodes };
}

/** Same geometry but with random (invalid) data, to measure false accepts. */
export function buildRandomModel(profileId: number, seed: number, opt: Partial<ModelOptions> = {}): MarkerModel {
  const o = { ...DEFAULT_MODEL, ...opt };
  const p = getProfile(profileId);
  const C = latticeCols(p);
  const R = latticeRows(p);
  const r = rng(seed);
  const nodes: (NodeDot | null)[] = new Array(C * R).fill(null);
  const put = (i: number, j: number, rel: number) => (nodes[j * C + i] = { dx: 0, dy: 0, r: rel / 2 });
  put(0, 0, o.anchorRel);
  put(C - 1, 0, o.anchorRel);
  put(0, R - 1, o.anchorRel);
  put(C - 1, R - 1, o.alignRel);
  for (let j = 1; j <= p.dataRows; j++) for (let i = 1; i <= p.dataCols; i++) if (r() < 0.5) put(i, j, o.dotRel);
  return { cols: C, rows: R, nodes };
}

export interface SceneParams {
  width: number;
  height: number;
  pxPerPitch: number; // scale at the image centre
  rotationDeg: number;
  tiltXDeg: number;
  tiltYDeg: number;
  offsetX: number;
  offsetY: number;
  blur: number; // box-blur radius in px (0 = none)
  noise: number; // grey-level std-dev
  paper: number;
  ink: number;
  shading: number; // 0..0.5 lighting gradient
  seed: number;
}

export const DEFAULT_SCENE: SceneParams = {
  width: 640,
  height: 480,
  pxPerPitch: 8,
  rotationDeg: 0,
  tiltXDeg: 0,
  tiltYDeg: 0,
  offsetX: 0,
  offsetY: 0,
  blur: 0,
  noise: 0,
  paper: 225,
  ink: 35,
  shading: 0,
  seed: 1,
};

function projectionMatrix(model: MarkerModel, s: SceneParams): Float64Array | null {
  const hx = (model.cols - 1) / 2;
  const hy = (model.rows - 1) / 2;
  const f = s.width * 1.2;
  const D = f / s.pxPerPitch;
  const rot = (s.rotationDeg * Math.PI) / 180;
  const tx = (s.tiltXDeg * Math.PI) / 180;
  const ty = (s.tiltYDeg * Math.PI) / 180;
  const proj = (x: number, y: number): number[] => {
    let X = x * Math.cos(rot) - y * Math.sin(rot);
    let Y = x * Math.sin(rot) + y * Math.cos(rot);
    let Z = 0;
    // tilt about X
    const Y1 = Y * Math.cos(tx) - Z * Math.sin(tx);
    const Z1 = Y * Math.sin(tx) + Z * Math.cos(tx);
    Y = Y1;
    Z = Z1;
    // tilt about Y
    const X2 = X * Math.cos(ty) + Z * Math.sin(ty);
    const Z2 = -X * Math.sin(ty) + Z * Math.cos(ty);
    X = X2;
    Z = Z2;
    const k = f / (D + Z);
    return [s.width / 2 + s.offsetX + X * k, s.height / 2 + s.offsetY + Y * k];
  };
  const src = [[-hx, -hy], [hx, -hy], [-hx, hy], [hx, hy]];
  return solveHomography(src, src.map(([x, y]) => proj(x, y)));
}

export function renderScene(model: MarkerModel | null, s: SceneParams): Uint8Array {
  const { width: W, height: H } = s;
  const r = rng(s.seed * 7919 + 13);
  const buf = new Float32Array(W * H);
  const gx = Math.cos(s.seed * 1.7);
  const gy = Math.sin(s.seed * 1.7);
  const inv = model ? (() => {
    const m = projectionMatrix(model, s);
    return m ? invert3(m) : null;
  })() : null;
  const hx = model ? (model.cols - 1) / 2 : 0;
  const hy = model ? (model.rows - 1) / 2 : 0;
  const offs = [1 / 6, 0.5, 5 / 6];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const light = 1 + s.shading * (((x / W - 0.5) * gx + (y / H - 0.5) * gy) * 2);
      let cov = 0;
      if (model && inv) {
        for (const oy of offs) {
          for (const ox of offs) {
            const X = x + ox;
            const Y = y + oy;
            const w = inv[6] * X + inv[7] * Y + inv[8];
            const u = (inv[0] * X + inv[1] * Y + inv[2]) / w + hx;
            const v = (inv[3] * X + inv[4] * Y + inv[5]) / w + hy;
            const i = Math.round(u);
            const j = Math.round(v);
            if (i < 0 || j < 0 || i >= model.cols || j >= model.rows) continue;
            const nd = model.nodes[j * model.cols + i];
            if (!nd) continue;
            const dx = u - (i + nd.dx);
            const dy = v - (j + nd.dy);
            if (dx * dx + dy * dy <= nd.r * nd.r) cov++;
          }
        }
        cov /= 9;
      }
      const paper = s.paper * light;
      const ink = s.ink * light;
      buf[y * W + x] = paper * (1 - cov) + ink * cov;
    }
  }
  if (s.blur > 0) boxBlur(buf, W, H, s.blur);
  const out = new Uint8Array(W * H);
  for (let i = 0; i < out.length; i++) {
    const v = buf[i] + (s.noise > 0 ? gauss(r) * s.noise : 0);
    out[i] = v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
  }
  return out;
}

export function boxBlur(a: Float32Array, W: number, H: number, radius: number): void {
  const r = Math.max(1, Math.round(radius));
  const tmp = new Float32Array(a.length);
  const pass = (src: Float32Array, dst: Float32Array, horizontal: boolean) => {
    const n = horizontal ? W : H;
    const lines = horizontal ? H : W;
    for (let l = 0; l < lines; l++) {
      for (let i = 0; i < n; i++) {
        let sum = 0;
        let cnt = 0;
        for (let k = -r; k <= r; k++) {
          const t = i + k;
          if (t < 0 || t >= n) continue;
          sum += horizontal ? src[l * W + t] : src[t * W + l];
          cnt++;
        }
        const val = sum / cnt;
        if (horizontal) dst[l * W + i] = val;
        else dst[i * W + l] = val;
      }
    }
  };
  pass(a, tmp, true);
  pass(tmp, a, false);
}

export interface BenchConfig {
  trials: number;
  profileId: number;
  width: number;
  height: number;
  pxPerPitchMin: number;
  pxPerPitchMax: number;
  tiltMaxDeg: number;
  blurMax: number;
  noiseMax: number;
  jitterMax: number; // hand-drawn position error (pitch units)
  sizeVarMax: number;
  dotRel: number;
  seed: number;
  falsePositiveTrials: number;
}

export const DEFAULT_BENCH: BenchConfig = {
  trials: 40,
  profileId: 0,
  width: 640,
  height: 480,
  pxPerPitchMin: 6,
  pxPerPitchMax: 12,
  tiltMaxDeg: 25,
  blurMax: 1,
  noiseMax: 6,
  jitterMax: 0,
  sizeVarMax: 0,
  dotRel: 0.6,
  seed: 1,
  falsePositiveTrials: 20,
};

export interface BenchResult {
  trials: number;
  correct: number;
  wrong: number;
  missed: number;
  reasons: Partial<Record<FailReason, number>>;
  medianMs: number;
  p95Ms: number;
  falsePositiveTrials: number;
  falseAccepts: number;
}

const yieldUi = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

export async function runBench(
  cfg: BenchConfig,
  scanOpts: Partial<ScanOptions> = {},
  onProgress?: (done: number, total: number) => void,
): Promise<BenchResult> {
  const r = rng(cfg.seed);
  const scratch = new Scratch();
  const times: number[] = [];
  const reasons: Partial<Record<FailReason, number>> = {};
  let correct = 0;
  let wrong = 0;
  let missed = 0;
  const total = cfg.trials + cfg.falsePositiveTrials;
  const u = (a: number, b: number) => a + (b - a) * r();
  const sign = () => (r() < 0.5 ? -1 : 1);
  const scene = (): SceneParams => ({
    ...DEFAULT_SCENE,
    width: cfg.width,
    height: cfg.height,
    pxPerPitch: u(cfg.pxPerPitchMin, cfg.pxPerPitchMax),
    rotationDeg: u(0, 360),
    tiltXDeg: sign() * u(0, cfg.tiltMaxDeg),
    tiltYDeg: sign() * u(0, cfg.tiltMaxDeg),
    offsetX: u(-0.08, 0.08) * cfg.width,
    offsetY: u(-0.08, 0.08) * cfg.height,
    blur: r() < 0.5 ? 0 : u(0, cfg.blurMax),
    noise: u(0, cfg.noiseMax),
    shading: u(0, 0.25),
    seed: Math.floor(r() * 1e6),
  });

  for (let t = 0; t < cfg.trials; t++) {
    const id = randomId();
    const model = buildModel(id, cfg.profileId, {
      dotRel: cfg.dotRel,
      jitter: u(0, cfg.jitterMax),
      sizeVar: u(0, cfg.sizeVarMax),
      seed: Math.floor(r() * 1e6),
    });
    const img = renderScene(model, scene());
    scratch.ensure(cfg.width, cfg.height);
    scratch.gray.set(img);
    const res = scanScratch(scratch, scanOpts);
    times.push(res.timings.totalMs);
    if (res.ok && res.id === id) correct++;
    else if (res.ok) wrong++;
    else {
      missed++;
      if (res.reason) reasons[res.reason] = (reasons[res.reason] ?? 0) + 1;
    }
    onProgress?.(t + 1, total);
    if (t % 2 === 1) await yieldUi();
  }

  let falseAccepts = 0;
  for (let t = 0; t < cfg.falsePositiveTrials; t++) {
    const model = buildRandomModel(cfg.profileId, Math.floor(r() * 1e6), { dotRel: cfg.dotRel });
    const img = renderScene(model, scene());
    scratch.ensure(cfg.width, cfg.height);
    scratch.gray.set(img);
    if (scanScratch(scratch, scanOpts).ok) falseAccepts++;
    onProgress?.(cfg.trials + t + 1, total);
    if (t % 2 === 1) await yieldUi();
  }

  const sorted = times.slice().sort((a, b) => a - b);
  const pick = (q: number) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] : 0);
  return {
    trials: cfg.trials,
    correct,
    wrong,
    missed,
    reasons,
    medianMs: pick(0.5),
    p95Ms: pick(0.95),
    falsePositiveTrials: cfg.falsePositiveTrials,
    falseAccepts,
  };
}
