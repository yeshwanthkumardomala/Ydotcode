import { describe, expect, it } from 'vitest';
import { DuplicateIdError, LocalRegistry, MemoryKV } from '../src/registry/store';
import { estimateScan } from '../src/lab/sizeCalc';
import { DEFAULT_SETTINGS, resolveLayout } from '../src/engine/layout';

const rec = (id: string) => ({ id, name: 'x', profileId: 0, widthMm: 50, heightMm: 30 });

describe('registry', () => {
  it('registers, rejects duplicates, changes status, removes', () => {
    const r = new LocalRegistry(new MemoryKV());
    r.register(rec('AAAAAAAA'));
    expect(() => r.register(rec('AAAAAAAA'))).toThrow(DuplicateIdError);
    expect(r.setStatus('AAAAAAAA', 'revoked')).toBe(true);
    expect(r.get('AAAAAAAA')?.status).toBe('revoked');
    expect(r.setStatus('NOPE', 'active')).toBe(false);
    expect(r.remove('AAAAAAAA')).toBe(true);
    expect(r.list()).toHaveLength(0);
  });
  it('export/import never overwrites and rejects bad files', () => {
    const a = new LocalRegistry(new MemoryKV());
    a.register(rec('AAAAAAAA'));
    a.register(rec('BBBBBBBB'));
    const json = a.exportJson();
    const b = new LocalRegistry(new MemoryKV());
    b.register(rec('AAAAAAAA'));
    b.setStatus('AAAAAAAA', 'suspended');
    expect(b.importJson(json)).toEqual({ added: 1, skipped: 1 });
    expect(b.get('AAAAAAAA')?.status).toBe('suspended');
    expect(() => b.importJson('{"x":1}')).toThrow();
    expect(() => b.importJson('not json')).toThrow();
  });
  it('survives corrupt storage', () => {
    const kv = new MemoryKV();
    kv.setItem('ydotcode.registry.v1', '{{{');
    expect(new LocalRegistry(kv).list()).toEqual([]);
  });
});

describe('size calculator', () => {
  const layout = resolveLayout({ ...DEFAULT_SETTINGS, id: 'ABCD2345' });
  it('closer or larger frame gives more pixels per dot', () => {
    const near = estimateScan(layout, 10, 1280);
    const far = estimateScan(layout, 30, 1280);
    expect(near.pitchPx).toBeGreaterThan(far.pitchPx);
    expect(estimateScan(layout, 20, 1920).pitchPx).toBeGreaterThan(estimateScan(layout, 20, 640).pitchPx);
  });
  it('flags too-big at 10 cm for a large label and too-small when tiny in frame', () => {
    const big = resolveLayout({ ...DEFAULT_SETTINGS, widthMm: 150, heightMm: 100, id: 'ABCD2345' });
    expect(estimateScan(big, 10, 1280).verdict).toBe('too-big');
    expect(estimateScan(layout, 30, 640).verdict).toBe('too-small');
  });
});
