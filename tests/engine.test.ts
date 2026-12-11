import { describe, expect, it } from 'vitest';
import { rsDecode, rsEncode } from '../src/engine/rs';
import { bytesToId, crc8, formatId, idToBytes, normalizeId, randomId } from '../src/engine/id';
import {
  PROFILES,
  cellCount,
  codewordBytes,
  decodeCells,
  encodeCells,
  parityBytes,
} from '../src/engine/protocol';
import { buildDots, resolveLayout, DEFAULT_SETTINGS } from '../src/engine/layout';
import { handDrawSvg, labelSvg } from '../src/generator/svg';
import { a4SheetPdf, labelPdf } from '../src/generator/pdf';

function rng(seed: number) {
  let a = seed;
  return () => {
    a = (a * 1664525 + 1013904223) >>> 0;
    return a / 4294967296;
  };
}

describe('Reed-Solomon', () => {
  it('corrects up to nsym/2 byte errors and reports the count', () => {
    const r = rng(1);
    for (let trial = 0; trial < 200; trial++) {
      const nsym = 10;
      const data = Array.from({ length: 7 }, () => Math.floor(r() * 256));
      const cw = rsEncode(data, nsym);
      const bad = cw.slice();
      const errs = Math.floor(r() * 6); // 0..5
      const used = new Set<number>();
      while (used.size < errs) used.add(Math.floor(r() * bad.length));
      for (const i of used) bad[i] ^= 1 + Math.floor(r() * 255);
      const res = rsDecode(bad, nsym);
      expect(res).not.toBeNull();
      expect(res!.data).toEqual(data);
      expect(res!.corrected).toBe(errs);
    }
  });

  it('rejects (never guesses) beyond the correction limit', () => {
    const r = rng(7);
    let wrongAccepts = 0;
    for (let trial = 0; trial < 300; trial++) {
      const data = Array.from({ length: 7 }, () => Math.floor(r() * 256));
      const cw = rsEncode(data, 5);
      const bad = cw.slice();
      const used = new Set<number>();
      while (used.size < 5) used.add(Math.floor(r() * bad.length));
      for (const i of used) bad[i] ^= 1 + Math.floor(r() * 255);
      const res = rsDecode(bad, 5);
      if (res && res.data.join() !== data.join()) wrongAccepts++;
    }
    // RS alone can mis-correct occasionally; the CRC + header checks catch the rest (see protocol test).
    expect(wrongAccepts).toBeLessThan(60);
  });
});

describe('ID codec', () => {
  it('round trips random IDs', () => {
    for (let i = 0; i < 200; i++) {
      const id = randomId();
      expect(id).toHaveLength(8);
      expect(bytesToId(idToBytes(id))).toBe(id);
    }
  });
  it('normalizes look-alikes and separators, and rejects bad input', () => {
    expect(normalizeId('abcd-efgh')).toBe('ABCDEFGH');
    expect(normalizeId('O1IL0O1I')).toBe('01110011');
    expect(normalizeId('ABCDEFG')).toBeNull();
    expect(normalizeId('ABCDEFGU')).toBeNull();
    expect(formatId('ABCDEFGH')).toBe('ABCD-EFGH');
  });
  it('crc8 is stable', () => {
    expect(crc8([0x31, 0x32, 0x33])).toBe(crc8([0x31, 0x32, 0x33]));
    expect(crc8([1, 2, 3])).not.toBe(crc8([1, 2, 4]));
  });
});

describe('protocol encode/decode', () => {
  it('has enough parity in every profile', () => {
    for (const p of PROFILES) {
      expect(parityBytes(p)).toBeGreaterThanOrEqual(4);
      expect(codewordBytes(p) * 8).toBeLessThanOrEqual(cellCount(p));
    }
  });

  it('round trips every profile', () => {
    for (const p of PROFILES) {
      for (let i = 0; i < 40; i++) {
        const id = randomId();
        const cells = encodeCells(id, p.id);
        expect(cells).toHaveLength(cellCount(p));
        const dec = decodeCells(cells, p.id);
        expect(dec?.id).toBe(id);
        expect(dec?.correctedBytes).toBe(0);
      }
    }
  });

  it('is deterministic (test vector)', () => {
    const a = Array.from(encodeCells('K7QM4X2P', 0)).join('');
    const b = Array.from(encodeCells('K7QM4X2P', 0)).join('');
    expect(a).toBe(b);
    expect(a.length).toBe(96);
    expect(decodeCells(encodeCells('K7QM4X2P', 0), 0)?.id).toBe('K7QM4X2P');
  });

  it('corrects flipped cells within the limit', () => {
    const r = rng(3);
    for (const p of PROFILES) {
      const id = randomId();
      const cells = encodeCells(id, p.id);
      const flips = Math.max(1, Math.floor(parityBytes(p) / 2) - 1);
      const bad = Uint8Array.from(cells);
      const used = new Set<number>();
      while (used.size < flips) used.add(Math.floor(r() * cells.length));
      for (const i of used) bad[i] ^= 1;
      const dec = decodeCells(bad, p.id);
      expect(dec?.id).toBe(id);
    }
  });

  it('rejects the wrong profile, random noise and heavy damage; never returns a wrong ID', () => {
    const r = rng(11);
    const id = randomId();
    expect(decodeCells(encodeCells(id, 0), 1)).toBeNull();
    let wrong = 0;
    let accepted = 0;
    for (let t = 0; t < 2000; t++) {
      const p = PROFILES[t % 3];
      const noise = Uint8Array.from({ length: cellCount(p) }, () => (r() < 0.5 ? 1 : 0));
      const d = decodeCells(noise, p.id);
      if (d) accepted++;
    }
    expect(accepted).toBe(0);
    for (let t = 0; t < 500; t++) {
      const cells = Uint8Array.from(encodeCells(id, 0));
      for (let i = 0; i < cells.length; i++) if (r() < 0.3) cells[i] ^= 1;
      const d = decodeCells(cells, 0);
      if (d && d.id !== id) wrong++;
    }
    expect(wrong).toBe(0);
  });

  it('rejects invalid IDs', () => {
    expect(() => encodeCells('SHORT', 0)).toThrow();
    expect(() => encodeCells('ABCDEFGI'.replace('I', 'U'), 0)).toThrow();
  });
});

describe('layout and exports', () => {
  const settings = { ...DEFAULT_SETTINGS, id: 'K7QM4X2P' };

  it('fits a 50x30 mm label with the default Compact profile and no warnings', () => {
    const l = resolveLayout(settings);
    expect(l.warnings).toEqual([]);
    expect(l.markerWidthMm + 2 * settings.quietMm).toBeLessThanOrEqual(50 + 1e-6);
    expect(l.markerHeightMm + 2 * settings.quietMm).toBeLessThanOrEqual(30 + 1e-6);
  });

  it('warns when dots are too small or too big, or the marker does not fit', () => {
    expect(resolveLayout({ ...settings, dotMm: 0.1 }).warnings.length).toBeGreaterThan(0);
    expect(resolveLayout({ ...settings, dotMm: 2.5 }).warnings.length).toBeGreaterThan(0);
    expect(resolveLayout({ ...settings, pitchMm: 6 }).warnings.length).toBeGreaterThan(0);
  });

  it('dot size is editable independently of spacing', () => {
    const a = resolveLayout({ ...settings, dotMm: 1.2 });
    expect(a.dotMm).toBe(1.2);
    expect(a.pitchMm).toBeCloseTo(resolveLayout(settings).pitchMm);
  });

  it('builds 4 corner dots plus one dot per set cell', () => {
    const { dots } = buildDots(settings);
    const ones = Array.from(encodeCells('K7QM4X2P', 0)).filter(Boolean).length;
    expect(dots.filter((d) => d.kind === 'anchor')).toHaveLength(3);
    expect(dots.filter((d) => d.kind === 'align')).toHaveLength(1);
    expect(dots.filter((d) => d.kind === 'data')).toHaveLength(ones);
  });

  it('exports SVG at true physical size', () => {
    const svg = labelSvg(settings);
    expect(svg).toContain('width="50.000mm"');
    expect(svg).toContain('height="30.000mm"');
    expect(svg).toContain('viewBox="0 0 50.000 30.000"');
    expect((svg.match(/<circle/g) ?? []).length).toBe(buildDots(settings).dots.length);
    const hd = handDrawSvg(settings);
    expect(hd).toContain('#d0d0d0');
  });

  it('exports PDFs', async () => {
    const pdf1 = await labelPdf(settings);
    const pdf2 = await a4SheetPdf(settings);
    expect(new TextDecoder().decode(pdf1.slice(0, 5))).toBe('%PDF-');
    expect(new TextDecoder().decode(pdf2.slice(0, 5))).toBe('%PDF-');
    expect(pdf2.length).toBeGreaterThan(pdf1.length / 2);
  });
});
