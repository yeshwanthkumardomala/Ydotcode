import { describe, expect, it } from 'vitest';
import { DEFAULT_BENCH, DEFAULT_SCENE, buildModel, buildRandomModel, renderScene, runBench } from '../src/lab/sim';
import { Scratch, scanScratch } from '../src/vision/scan';
import { PROFILES } from '../src/engine/protocol';

function scan(id: string, profileId: number, scene: Partial<typeof DEFAULT_SCENE>, model = {}) {
  const sc = { ...DEFAULT_SCENE, ...scene };
  const img = renderScene(buildModel(id, profileId, model), sc);
  const s = new Scratch();
  s.ensure(sc.width, sc.height);
  s.gray.set(img);
  return scanScratch(s);
}

describe('scanner on clean synthetic labels', () => {
  it('reads every profile upright', () => {
    for (const p of PROFILES) {
      const res = scan('K7QM4X2P', p.id, { pxPerPitch: 9 });
      expect(res.ok, `profile ${p.id}: ${res.reason}`).toBe(true);
      expect(res.id).toBe('K7QM4X2P');
    }
  });

  it('reads at every rotation (30 degree steps)', () => {
    for (let rot = 0; rot < 360; rot += 30) {
      const res = scan('A2B3C4D5', 0, { pxPerPitch: 9, rotationDeg: rot });
      expect(res.ok, `rot ${rot}: ${res.reason}`).toBe(true);
      expect(res.id).toBe('A2B3C4D5');
    }
  });

  it('reads with perspective tilt, blur, noise and uneven lighting', () => {
    const res = scan('Z9Y8X7W6', 0, {
      pxPerPitch: 10,
      rotationDeg: 47,
      tiltXDeg: 25,
      tiltYDeg: -20,
      blur: 1,
      noise: 5,
      shading: 0.2,
    });
    expect(res.ok, res.reason).toBe(true);
    expect(res.id).toBe('Z9Y8X7W6');
  });

  it('reports quality information', () => {
    const res = scan('K7QM4X2P', 0, { pxPerPitch: 9 });
    expect(res.quality?.pitchPx).toBeGreaterThan(7);
    expect(res.quality?.profileId).toBe(0);
    expect(res.quality?.contrast).toBeGreaterThan(100);
  });
});

describe('scanner never returns a wrong ID', () => {
  it('fails cleanly on an empty frame', () => {
    const s = new Scratch();
    s.ensure(320, 240);
    s.gray.fill(200);
    const res = scanScratch(s);
    expect(res.ok).toBe(false);
    expect(res.reason).toBe('no-dots');
  });

  it('rejects structurally valid labels carrying random (invalid) data', () => {
    let accepted = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const sc = { ...DEFAULT_SCENE, pxPerPitch: 9, rotationDeg: seed * 11, seed };
      const img = renderScene(buildRandomModel(seed % 3, seed), sc);
      const s = new Scratch();
      s.ensure(sc.width, sc.height);
      s.gray.set(img);
      if (scanScratch(s).ok) accepted++;
    }
    expect(accepted).toBe(0);
  });
});

describe('benchmark (synthetic, not a camera result)', () => {
  it('640x480, ~9 px dot spacing, tilt/blur/noise: high success, zero wrong IDs', async () => {
    const res = await runBench({ ...DEFAULT_BENCH, trials: 60, pxPerPitchMin: 8, pxPerPitchMax: 12, seed: 5 });
    console.log('bench 640x480', JSON.stringify(res));
    expect(res.wrong).toBe(0);
    expect(res.falseAccepts).toBe(0);
    expect(res.correct / res.trials).toBeGreaterThanOrEqual(0.9);
  });

  it('hand-drawn tolerance: reports honestly, never a wrong ID', async () => {
    const res = await runBench({
      ...DEFAULT_BENCH,
      profileId: 2,
      trials: 40,
      pxPerPitchMin: 9,
      pxPerPitchMax: 14,
      jitterMax: 0.06,
      sizeVarMax: 0.2,
      dotRel: 0.62,
      seed: 9,
    });
    console.log('bench hand-drawn', JSON.stringify(res));
    expect(res.wrong).toBe(0);
  });
});
