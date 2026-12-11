import { describe, expect, it } from 'vitest';
import { MAX_K, capacity, decodeSlots, encodeSlots, SLOTS, slotPositions, LAYOUT_IDS } from '../src/frame/protocol';
import { DEFAULT_FRAME, resolveFrame } from '../src/frame/layout';
import { frameSvg } from '../src/frame/svg';
import { DEFAULT_FRAME_SCENE, DEFAULT_FRAME_BENCH, renderFrameScene, runFrameBench } from '../src/frame/sim';
import { Scratch } from '../src/vision/scan';
import { scanFrameScratch } from '../src/frame/scan';

describe('frame protocol', () => {
  it('round-trips every number for every dot count', () => {
    for (let k = 1; k <= MAX_K; k++) {
      const cap = capacity(k);
      for (let n = 0; n <= cap.maxNumber; n++) {
        const flags = encodeSlots(n, k)!;
        expect(flags.filter(Boolean).length).toBe(k);
        expect(decodeSlots(flags)).toEqual({ number: n, k });
      }
    }
  });
  it('rejects numbers that do not fit', () => {
    expect(encodeSlots(capacity(6).maxNumber + 1, 6)).toBeNull();
    expect(encodeSlots(-1, 6)).toBeNull();
    expect(encodeSlots(1.5, 6)).toBeNull();
  });
  it('detects almost all single-slot mistakes with 6 code dots', () => {
    let undetected = 0, total = 0;
    for (let n = 0; n <= capacity(6).maxNumber; n += 3) {
      const flags = encodeSlots(n, 6)!;
      for (let i = 0; i < SLOTS; i++) {
        const f = flags.slice();
        f[i] = !f[i];
        total++;
        const d = decodeSlots(f);
        if (d && d.number !== n) undetected++;
      }
    }
    expect(undetected / total).toBeLessThan(0.01);
  });
  it('has 24 slots in every layout', () => {
    for (const l of LAYOUT_IDS) expect(slotPositions(l)).toHaveLength(SLOTS);
  });
});

describe('frame layout', () => {
  it('total dots = 4 + code dots, and warns when the number does not fit', () => {
    for (const k of [1, 3, 6]) expect(resolveFrame({ ...DEFAULT_FRAME, codeDots: k, number: 0 }).dots).toHaveLength(4 + k);
    expect(resolveFrame({ ...DEFAULT_FRAME, number: 99999 }).numberOk).toBe(false);
    expect(resolveFrame({ ...DEFAULT_FRAME, codeMm: 5 }).warnings.length).toBeGreaterThan(0);
  });
  it('svg has true size', () => {
    expect(frameSvg(DEFAULT_FRAME)).toContain('width="85.000mm"');
  });
});

describe('frame scanner (synthetic)', () => {
  const scratch = new Scratch();
  const scan = (rot: number, tx: number, ty: number, frac: number, n: number, extra = {}) => {
    const st = { ...DEFAULT_FRAME, number: n };
    const dots = resolveFrame(st).dots;
    const sc = { ...DEFAULT_FRAME_SCENE, cardFrac: frac, rotationDeg: rot, tiltXDeg: tx, tiltYDeg: ty, ...extra };
    const g = renderFrameScene(dots, st.widthMm, st.heightMm, st.shape, sc);
    scratch.ensure(sc.width, sc.height);
    scratch.gray.set(g);
    return scanFrameScratch(scratch);
  };
  it('reads at any rotation', () => {
    for (let rot = 0; rot < 360; rot += 30) {
      const r = scan(rot, 0, 0, 0.7, 482);
      expect(r.ok, `rot ${rot}: ${r.reason}`).toBe(true);
      expect(r.number).toBe(482);
    }
  });
  it('reads with tilt, blur and noise', () => {
    const r = scan(40, 25, -20, 0.6, 77, { blur: 1, noise: 6, seed: 3 });
    expect(r.ok).toBe(true);
    expect(r.number).toBe(77);
  });
  it('empty frame is rejected', () => {
    scratch.ensure(640, 480);
    scratch.gray.fill(200);
    expect(scanFrameScratch(scratch).ok).toBe(false);
  });
  it('bench: no wrong numbers and no false accepts', async () => {
    const r = await runFrameBench({ ...DEFAULT_FRAME_BENCH, trials: 40, falsePositiveTrials: 20 });
    expect(r.wrong).toBe(0);
    expect(r.falseAccepts).toBe(0);
    console.log('frame bench', JSON.stringify(r));
    require('fs').writeFileSync('/tmp/claude-0/s/540164379774/scratchpad/framebench.json', JSON.stringify(r));
    expect(r.correct / r.trials).toBeGreaterThanOrEqual(0.85);
  });
});
