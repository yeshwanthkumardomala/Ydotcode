import { useEffect, useMemo, useState } from 'react';
import { DEFAULT_FRAME, cardId, resolveFrame, type FrameSettings } from '../frame/layout';
import { capacity, formatCard } from '../frame/protocol';
import { frameSvg, framePdf } from '../frame/svg';
import { estimateFrame } from '../lab/sizeCalc';
import { browserRegistry, DuplicateIdError } from '../registry/store';
import { download } from '../app/download';
import { AutoSlider, NumInput, Section, Stepper } from './fields';
import { LabelCanvas } from './LabelCanvas';

const PRESETS: [string, number, number][] = [['85 × 55 card', 85, 55], ['55 × 85 card', 55, 85], ['100 × 70', 100, 70], ['60 × 60', 60, 60]];
const verdictText = { good: 'Good', marginal: 'Marginal', 'too-small': 'Too small', 'too-big': 'Too big' } as const;

export function FrameStudio() {
  const [s, setS] = useState<FrameSettings>({ ...DEFAULT_FRAME });
  const [bg, setBg] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);
  const set = (p: Partial<FrameSettings>) => setS((o) => ({ ...o, ...p }));
  useEffect(() => () => { if (bg) URL.revokeObjectURL(bg); }, [bg]);

  const r = useMemo(() => resolveFrame(s), [s]);
  const cap = capacity(Math.min(6, Math.max(1, s.codeDots)));
  const svgPreview = useMemo(() => frameSvg(s, true), [s]);
  const est = useMemo(() => [10, 20, 30].map((d) => [640, 1280, 1920].map((w) => estimateFrame(s, d, w))), [s]);
  const fname = `ydotcode-card-${formatCard(s.number)}`;
  const weak = s.codeDots < 3;

  const reg = () => {
    try {
      browserRegistry().register({ id: cardId(s.number), name: name.trim() || `Card ${formatCard(s.number)}`, profileId: 9, widthMm: s.widthMm, heightMm: s.heightMm, kind: 'frame' });
      setToast({ ok: true, text: `Saved card ${formatCard(s.number)} to the Registry.` });
    } catch (e) {
      setToast({ ok: false, text: e instanceof DuplicateIdError ? 'That card number is already in the Registry. Choose another.' : 'Could not save to the Registry.' });
    }
  };

  return (
    <div className="studio">
      <div className="pin">
        <LabelCanvas svg={svgPreview} wMm={s.widthMm} hMm={s.heightMm} backdrop={bg} />
        <dl className="readout">
          <div><dt>Total dots</dt><dd className="mono">{r.totalDots}</dd></div>
          <div><dt>Card number</dt><dd className="mono">{formatCard(s.number)}</dd></div>
          <div><dt>Numbers possible</dt><dd className="mono">0–{cap.maxNumber}</dd></div>
          <div><dt>Error check</dt><dd className="mono">1 in {2 ** cap.checkBits}</dd></div>
        </dl>
        {r.warnings.length > 0 && <ul className="notes warn" role="status">{r.warnings.map((w) => <li key={w}>{w}</li>)}</ul>}
      </div>

      <aside className="inspector" aria-label="Card frame settings">
        <Section title="Card" sub={`${s.widthMm} × ${s.heightMm} mm`} open>
          <div className="seg wrap" role="group" aria-label="Card presets">
            {PRESETS.map(([l, w, h]) => <button key={l} type="button" aria-pressed={s.widthMm === w && s.heightMm === h} onClick={() => set({ widthMm: w, heightMm: h })}>{l}</button>)}
          </div>
          <div className="pair">
            <Stepper label="Width" unit="mm" value={s.widthMm} min={30} max={300} onChange={(v) => set({ widthMm: v })} />
            <Stepper label="Height" unit="mm" value={s.heightMm} min={30} max={300} onChange={(v) => set({ heightMm: v })} />
          </div>
        </Section>

        <Section title="Dots" sub={`${r.totalDots} in total`} open>
          <span className="lbl">Total dots (4 corners + code dots)</span>
          <div className="seg wrap" role="group" aria-label="Total dots" style={{ marginTop: 6 }}>
            {[5, 6, 7, 8, 9, 10].map((t) => <button key={t} type="button" aria-pressed={s.codeDots + 4 === t} onClick={() => set({ codeDots: t - 4 })}>{t}</button>)}
          </div>
          {weak && <p className="notes warn">With {r.totalDots} dots the code has only {cap.combos} possible patterns and a weak error check. The scanner ignores these by default. Use 7 or more for reliable reads.</p>}
          <label className="field">
            <span className="lbl">Card number (0 to {cap.maxNumber})</span>
            <span className="idrow">
              <NumInput label="Card number" value={s.number} min={0} max={cap.maxNumber} onChange={(v) => set({ number: Math.round(v) })} />
              <button type="button" className="btn" onClick={() => set({ number: Math.floor(Math.random() * (cap.maxNumber + 1)) })}>Random</button>
            </span>
          </label>
          <div className="seg" role="group" aria-label="Dot shape" style={{ marginTop: 6 }}>
            <button type="button" aria-pressed={s.shape === 'square'} onClick={() => set({ shape: 'square' })}>Square</button>
            <button type="button" aria-pressed={s.shape === 'round'} onClick={() => set({ shape: 'round' })}>Round</button>
          </div>
          <AutoSlider label="Corner dots" unit="mm" value={s.cornerMm} auto={5} min={2} max={12} step={0.5} onChange={(v) => set({ cornerMm: v ?? 5 })} />
          <AutoSlider label="Code dots" unit="mm" value={s.codeMm} auto={3} min={0.8} max={8} step={0.25} onChange={(v) => set({ codeMm: v ?? 3 })} />
          <p className="hint">Corner dots find the card. The larger top-left dot shows which way up it is. Code dots sit along the edges and hold the number. Keep artwork off the line joining the dots.</p>
        </Section>

        <Section title="Advanced" sub="developer tuning">
          <Stepper label="Margin from edge" unit="mm" value={s.marginMm} min={0} max={30} step={0.5} onChange={(v) => set({ marginMm: v })} />
          <Stepper label="Top-left dot, times larger" value={s.tlScale} min={1.25} max={1.9} step={0.05} onChange={(v) => set({ tlScale: v })} />
          <label className="check"><input type="checkbox" checked={s.ring} onChange={(e) => set({ ring: e.target.checked })} /> White ring on two corners (for coloured cards)</label>
          {s.ring && <Stepper label="Ring width" unit="mm" value={s.ringMm} min={0.3} max={4} step={0.1} onChange={(v) => set({ ringMm: v })} />}
          <label className="check"><input type="checkbox" checked={s.outline} onChange={(e) => set({ outline: e.target.checked })} /> Cut-guide outline</label>
          <button type="button" className="btn ghost" onClick={() => setS({ ...DEFAULT_FRAME, number: s.number })}>Reset all settings</button>
        </Section>

        <Section title="Preview on your card" sub="stays on this device">
          <p className="hint">Choose a picture of your card design to see the dots on top of it. The picture is only shown here. It is not uploaded or saved.</p>
          <div className="pair">
            <label className="btn">Choose picture
              <input type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setBg(URL.createObjectURL(f)); }} />
            </label>
            <button type="button" className="btn ghost" disabled={!bg} onClick={() => setBg(null)}>Remove</button>
          </div>
        </Section>

        <Section title="Scan check" sub="estimate">
          <div className="heat" role="table" aria-label="Estimated scan quality">
            <div className="hr"><span /><span>640 px</span><span>1280 px</span><span>1920 px</span></div>
            {est.map((row, i) => (
              <div className="hr" key={i}>
                <span className="mono">{[10, 20, 30][i]} cm</span>
                {row.map((e) => (
                  <span key={e.frameWidthPx} className={`cell ${e.verdict}`} title={`code dot ${e.codePx.toFixed(1)} px, corner ${e.cornerPx.toFixed(1)} px`}>
                    {verdictText[e.verdict]}<small className="mono">{e.codePx.toFixed(1)} px</small>
                  </span>
                ))}
              </div>
            ))}
          </div>
          <p className="hint">The whole card must fit in the camera view. Pixels shown are the code dot size. About 5 or more reads well. A rough guide until tested on real phones.</p>
        </Section>

        <Section title="Export" sub="print at 100%" open>
          <button type="button" className="btn primary block" disabled={!r.numberOk} onClick={async () => download(new Uint8Array(await framePdf(s)), `${fname}.pdf`, 'application/pdf')}>Download PDF</button>
          <div className="pair">
            <button type="button" className="btn" disabled={!r.numberOk} onClick={() => download(frameSvg(s), `${fname}.svg`, 'image/svg+xml')}>SVG</button>
            <button type="button" className="btn" disabled={!r.numberOk} onClick={() => download(frameSvg(s, true), `${fname}-dots-only.svg`, 'image/svg+xml')}>Dots only (no background)</button>
          </div>
          <p className="hint">The dots-only file has no white background, so you can place it over your own card design at the same size.</p>
        </Section>

        <Section title="Registry" sub="save this card" open>
          <label className="field"><span className="lbl">Name</span><input value={name} placeholder="e.g. Yeshwanth, staff card" onChange={(e) => setName(e.target.value)} /></label>
          <button type="button" className="btn block" disabled={!r.numberOk} onClick={reg}>Save to Registry</button>
          {toast && <p className={toast.ok ? 'ok' : 'err'} role="status">{toast.text}</p>}
        </Section>
      </aside>
    </div>
  );
}
