import { applyH, invert3, solveHomography } from '../vision/homography';
import { Scratch, type ScanOptions } from '../vision/scan';
import { boxBlur, gauss, rng, type BenchResult } from '../lab/sim';
import { resolveFrame, DEFAULT_FRAME, type FrameDot, type FrameSettings } from './layout';
import { scanFrameScratch } from './scan';

export interface FrameScene {
  width: number;
  height: number;
  cardFrac: number; // card width as a fraction of the frame width
  rotationDeg: number;
  tiltXDeg: number;
  tiltYDeg: number;
  offsetX: number;
  offsetY: number;
  blur: number;
  noise: number;
  paper: number;
  ink: number;
  table: number;
  shading: number;
  seed: number;
}

export const DEFAULT_FRAME_SCENE: FrameScene = {
  width: 640, height: 480, cardFrac: 0.7, rotationDeg: 0, tiltXDeg: 0, tiltYDeg: 0, offsetX: 0, offsetY: 0,
  blur: 0, noise: 0, paper: 235, ink: 25, table: 150, shading: 0.1, seed: 1,
};


/** Camera model shared by the renderer and the in-view check. Card coordinates are centred on the card. */
export function frameCamera(cardW: number, cardH: number, s: FrameScene) {
  const { width: W, height: H } = s;
  const ppm = (s.cardFrac * W) / cardW;
  const f = W * 1.2;
  const Dd = f / ppm;
  const rot = (s.rotationDeg * Math.PI) / 180;
  const tx = (s.tiltXDeg * Math.PI) / 180;
  const ty = (s.tiltYDeg * Math.PI) / 180;
  const proj = (x: number, y: number): number[] => {
    let X = x * Math.cos(rot) - y * Math.sin(rot);
    let Y = x * Math.sin(rot) + y * Math.cos(rot);
    let Z = 0;
    const Y1 = Y * Math.cos(tx) - Z * Math.sin(tx);
    const Z1 = Y * Math.sin(tx) + Z * Math.cos(tx);
    Y = Y1; Z = Z1;
    const X2 = X * Math.cos(ty) + Z * Math.sin(ty);
    const Z2 = -X * Math.sin(ty) + Z * Math.cos(ty);
    X = X2; Z = Z2;
    const k = f / (Dd + Z);
    return [W / 2 + s.offsetX + X * k, H / 2 + s.offsetY + Y * k];
  };
  const hx = cardW / 2;
  const hy = cardH / 2;
  const src = [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]];
  const M = solveHomography(src, src.map(([x, y]) => proj(x, y)));
  return { M, inv: M ? invert3(M) : null, hx, hy, proj };
}

/** True when every given card point (mm from card top-left) lands inside the image with a small margin. */
export function inView(points: { x: number; y: number }[], cardW: number, cardH: number, s: FrameScene, margin = 6): boolean {
  const { M, hx, hy } = frameCamera(cardW, cardH, s);
  if (!M) return false;
  return points.every((p) => {
    const [x, y] = applyH(M, p.x - hx, p.y - hy);
    return x >= margin && y >= margin && x <= s.width - margin && y <= s.height - margin;
  });
}

/** Renders a card (white, with dark shapes) seen by a camera. Returns grayscale. */
export function renderFrameScene(dots: FrameDot[], cardW: number, cardH: number, shape: 'square' | 'round', s: FrameScene): Uint8Array {
  const { width: W, height: H } = s;
  const r = rng(s.seed * 7919 + 13);
  const { inv, hx, hy } = frameCamera(cardW, cardH, s);
  const buf = new Float32Array(W * H);
  const gx = Math.cos(s.seed * 1.7);
  const gy = Math.sin(s.seed * 1.7);
  const offs = [1 / 6, 0.5, 5 / 6];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const light = 1 + s.shading * (((x / W - 0.5) * gx + (y / H - 0.5) * gy) * 2);
      let ink = 0;
      let card = 0;
      if (inv) {
        for (const oy of offs) for (const ox of offs) {
          const X = x + ox, Y = y + oy;
          const w = inv[6] * X + inv[7] * Y + inv[8];
          const u = (inv[0] * X + inv[1] * Y + inv[2]) / w + hx; // mm on card
          const v = (inv[3] * X + inv[4] * Y + inv[5]) / w + hy;
          if (u < 0 || v < 0 || u > cardW || v > cardH) continue;
          card++;
          for (const d of dots) {
            const dx = Math.abs(u - d.x), dy = Math.abs(v - d.y);
            const hs = d.size / 2;
            if (dx > hs || dy > hs) continue;
            if (shape === 'square' || dx * dx + dy * dy <= hs * hs) { ink++; break; }
          }
        }
      }
      const cardCov = card / 9;
      const inkCov = ink / 9;
      buf[y * W + x] = s.table * light * (1 - cardCov) + (s.paper * (cardCov - inkCov) + s.ink * inkCov) * light;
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

export interface FrameBenchConfig {
  trials: number;
  width: number;
  height: number;
  cardFracMin: number;
  cardFracMax: number;
  tiltMaxDeg: number;
  blurMax: number;
  noiseMax: number;
  clutter: number; // random dark blobs on the card, like artwork
  codeDots: number;
  minCodeDots: number;
  seed: number;
  falsePositiveTrials: number;
  settings: FrameSettings;
}

export const DEFAULT_FRAME_BENCH: FrameBenchConfig = {
  trials: 40, width: 640, height: 480, cardFracMin: 0.4, cardFracMax: 0.75, tiltMaxDeg: 25, blurMax: 1, noiseMax: 6,
  clutter: 6, codeDots: 6, minCodeDots: 3, seed: 1, falsePositiveTrials: 20, settings: DEFAULT_FRAME,
};

const yieldUi = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

function clutterDots(r: () => number, n: number, W: number, H: number): FrameDot[] {
  const out: FrameDot[] = [];
  for (let i = 0; i < n; i++) out.push({ x: 15 + r() * (W - 30), y: 15 + r() * (H - 30), size: 1.5 + r() * 6, kind: 'code' }); // artwork stays off the frame line
  return out;
}

export async function runFrameBench(cfg: FrameBenchConfig, scanOpts: Partial<ScanOptions> = {}, onProgress?: (d: number, t: number) => void): Promise<BenchResult> {
  const r = rng(cfg.seed);
  const u = (a: number, b: number) => a + (b - a) * r();
  const scratch = new Scratch();
  const times: number[] = [];
  const reasons: BenchResult['reasons'] = {};
  let correct = 0, wrong = 0, missed = 0, falseAccepts = 0;
  const total = cfg.trials + cfg.falsePositiveTrials;
  const st = { ...cfg.settings, codeDots: cfg.codeDots };
  const base = resolveFrame(st);
  const maxN = base.maxNumber;
  for (let i = 0; i < total; i++) {
    const real = i < cfg.trials;
    let scene: FrameScene;
    // keep only trials where the whole frame is inside the picture (a cut-off card should be rejected anyway)
    let guard = 0;
    do {
      scene = {
      ...DEFAULT_FRAME_SCENE, width: cfg.width, height: cfg.height, cardFrac: u(cfg.cardFracMin, cfg.cardFracMax),
      rotationDeg: u(0, 360), tiltXDeg: u(-cfg.tiltMaxDeg, cfg.tiltMaxDeg), tiltYDeg: u(-cfg.tiltMaxDeg, cfg.tiltMaxDeg),
      offsetX: u(-0.03, 0.03) * cfg.width, offsetY: u(-0.03, 0.03) * cfg.height,
      blur: u(0, cfg.blurMax), noise: u(0, cfg.noiseMax), shading: 0.15, seed: cfg.seed * 1000 + i,
      };
    } while (!inView(base.corners, st.widthMm, st.heightMm, scene) && ++guard < 50);
    let dots: FrameDot[];
    let num = -1;
    if (real) {
      num = Math.floor(r() * (maxN + 1));
      dots = resolveFrame({ ...st, number: num }).dots;
    } else {
      // random dots with no valid structure
      dots = [];
      const n = 6 + Math.floor(r() * 8);
      for (let j = 0; j < n; j++) dots.push({ x: 5 + r() * (st.widthMm - 10), y: 5 + r() * (st.heightMm - 10), size: 2 + r() * 5, kind: 'code' });
    }
    dots = dots.concat(clutterDots(r, cfg.clutter, st.widthMm, st.heightMm));
    const gray = renderFrameScene(dots, st.widthMm, st.heightMm, st.shape, scene);
    scratch.ensure(scene.width, scene.height);
    scratch.gray.set(gray);
    const res = scanFrameScratch(scratch, scanOpts, { minCodeDots: cfg.minCodeDots });
    if (real) {
      times.push(res.timings.totalMs);
      if (res.ok && res.number === num) correct++;
      else if (res.ok) wrong++;
      else { missed++; reasons[res.reason as keyof typeof reasons] = (reasons[res.reason as keyof typeof reasons] ?? 0) + 1; }
    } else if (res.ok) falseAccepts++;
    if (i % 4 === 0) {
      onProgress?.(i + 1, total);
      await yieldUi();
    }
  }
  times.sort((a, b) => a - b);
  return {
    trials: cfg.trials, correct, wrong, missed, reasons,
    medianMs: times.length ? times[(times.length - 1) >> 1] : 0,
    p95Ms: times.length ? times[Math.min(times.length - 1, Math.floor(times.length * 0.95))] : 0,
    falsePositiveTrials: cfg.falsePositiveTrials, falseAccepts,
  };
}

void applyH;
