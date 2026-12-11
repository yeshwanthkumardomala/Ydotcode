import { useMemo, useState } from 'react';
import { DEFAULT_SETTINGS, resolveLayout, type LabelSettings } from '../engine/layout';
import { formatId, normalizeId, randomId } from '../engine/id';
import { PROFILES, cellCount, parityBytes } from '../engine/protocol';
import { labelSvg, handDrawSvg } from '../generator/svg';
import { labelPdf, a4SheetPdf } from '../generator/pdf';
import { estimateScan } from '../lab/sizeCalc';
import { browserRegistry, DuplicateIdError } from '../registry/store';
import { download } from '../app/download';
import { AutoSlider, Section, Stepper } from './fields';
import { LabelCanvas } from './LabelCanvas';

const PRESETS: [string, number, number][] = [
  ['50 × 30', 50, 30],
  ['40 × 25', 40, 25],
  ['60 × 40', 60, 40],
  ['70 × 50', 70, 50],
  ['85 × 55', 85, 55],
];
const PROFILE_NOTE = ['Largest dots, easiest to read', 'Balanced', 'Most damage-tolerant, smallest dots'];
const verdictText = { good: 'Good', marginal: 'Marginal', 'too-small': 'Too small', 'too-big': 'Too big' } as const;

export function Studio() {
  const [s, setS] = useState<LabelSettings>(() => ({ ...DEFAULT_SETTINGS, id: randomId() }));
  const [name, setName] = useState('');
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);
  const set = (p: Partial<LabelSettings>) => setS((o) => ({ ...o, ...p }));

  const idOk = normalizeId(s.id) !== null;
  const layout = useMemo(() => resolveLayout(s), [s]);
  const svg = useMemo(() => (idOk ? labelSvg(s) : ''), [s, idOk]);
  const est = useMemo(() => [10, 20, 30].map((d) => [640, 1280, 1920].map((w) => estimateScan(layout, d, w))), [layout]);
  const fname = `ydotcode-${normalizeId(s.id) ?? 'label'}`;

  const reg = () => {
    try {
      browserRegistry().register({ id: normalizeId(s.id)!, name: name.trim() || 'Untitled label', profileId: s.profileId, widthMm: s.widthMm, heightMm: s.heightMm });
      setToast({ ok: true, text: `Saved ${formatId(s.id)} to the Registry.` });
    } catch (e) {
      setToast({ ok: false, text: e instanceof DuplicateIdError ? 'That ID is already in the Registry. Generate a new one.' : 'Could not save to the Registry.' });
    }
  };

  return (
    <div className="studio">
      <div className="pin">
        {idOk ? <LabelCanvas svg={svg} wMm={s.widthMm} hMm={s.heightMm} /> : <div className="stage empty"><p>Enter a valid 8-character ID to see the label.</p></div>}
        <dl className="readout">
          <div><dt>Marker</dt><dd className="mono">{layout.markerWidthMm.toFixed(1)} × {layout.markerHeightMm.toFixed(1)} mm</dd></div>
          <div><dt>Spacing</dt><dd className="mono">{layout.pitchMm.toFixed(2)} mm</dd></div>
          <div><dt>Dot</dt><dd className="mono">{layout.dotMm.toFixed(2)} mm</dd></div>
          <div><dt>Corner dot</dt><dd className="mono">{layout.anchorMm.toFixed(2)} mm</dd></div>
        </dl>
        {layout.warnings.length > 0 && (
          <ul className="notes warn" role="status">
            {layout.warnings.map((w) => <li key={w}>{w}</li>)}
          </ul>
        )}
      </div>

      <aside className="inspector" aria-label="Label settings">
        <Section title="Size" sub={`${s.widthMm} × ${s.heightMm} mm`} open>
          <div className="seg wrap" role="group" aria-label="Size presets">
            {PRESETS.map(([l, w, h]) => (
              <button key={l} type="button" aria-pressed={s.widthMm === w && s.heightMm === h} onClick={() => set({ widthMm: w, heightMm: h })}>{l}</button>
            ))}
          </div>
          <div className="pair">
            <Stepper label="Width" unit="mm" value={s.widthMm} min={15} max={300} onChange={(v) => set({ widthMm: v })} />
            <Stepper label="Height" unit="mm" value={s.heightMm} min={10} max={300} onChange={(v) => set({ heightMm: v })} />
          </div>
        </Section>

        <Section title="Code" sub={idOk ? formatId(s.id) : 'invalid ID'} open>
          <div className="profiles" role="radiogroup" aria-label="Capacity profile">
            {PROFILES.map((p) => (
              <button key={p.id} type="button" role="radio" aria-checked={s.profileId === p.id} onClick={() => set({ profileId: p.id })}>
                <strong>{p.name.replace(/\s*\(.*\)/, '')}</strong>
                <span className="mono">{p.dataCols} × {p.dataRows}</span>
                <small>{PROFILE_NOTE[p.id]}</small>
              </button>
            ))}
          </div>
          <p className="hint">{cellCount(PROFILES[s.profileId])} data cells, {parityBytes(PROFILES[s.profileId])} bytes of error correction.</p>
          <label className="field">
            <span className="lbl">ID</span>
            <span className="idrow">
              <input className="idin mono" value={s.id} maxLength={9} spellCheck={false} autoCapitalize="characters" aria-invalid={!idOk} onChange={(e) => set({ id: e.target.value.toUpperCase() })} />
              <button type="button" className="btn" onClick={() => set({ id: randomId() })}>New ID</button>
            </span>
          </label>
          {!idOk && <p className="err">Use 8 characters: digits and letters except I, L, O and U.</p>}
        </Section>

        <Section title="Dots" sub="size and spacing" open>
          <AutoSlider label="Spacing" unit="mm" value={s.pitchMm} auto={layout.pitchMm} min={0.4} max={8} step={0.05} onChange={(v) => set({ pitchMm: v })} hint="Distance between dot centres." />
          <AutoSlider label="Dot size" unit="mm" value={s.dotMm} auto={layout.dotMm} min={0.15} max={6} step={0.05} onChange={(v) => set({ dotMm: v })} hint="Bigger dots scan from further away; ink may spread on cheap printers." />
        </Section>

        <Section title="Advanced" sub="developer tuning">
          <AutoSlider label="Corner dots" unit="mm" value={s.anchorMm} auto={layout.anchorMm} min={0.2} max={10} step={0.05} onChange={(v) => set({ anchorMm: v })} />
          <AutoSlider label="Alignment dot" unit="mm" value={s.alignMm} auto={layout.alignMm} min={0.15} max={8} step={0.05} onChange={(v) => set({ alignMm: v })} />
          <Stepper label="Margin" unit="mm" value={s.quietMm} min={0} max={20} step={0.5} onChange={(v) => set({ quietMm: v })} />
          <label className="check"><input type="checkbox" checked={s.outline} onChange={(e) => set({ outline: e.target.checked })} /> Cut-guide outline</label>
          <button type="button" className="btn ghost" onClick={() => setS((o) => ({ ...DEFAULT_SETTINGS, id: o.id }))}>Reset all settings</button>
        </Section>

        <Section title="Scan check" sub="estimate" >
          <div className="heat" role="table" aria-label="Estimated scan quality by distance and camera width">
            <div role="row" className="hr"><span /><span>640 px</span><span>1280 px</span><span>1920 px</span></div>
            {est.map((row, i) => (
              <div role="row" key={i} className="hr">
                <span className="mono">{[10, 20, 30][i]} cm</span>
                {row.map((e) => (
                  <span role="cell" key={e.frameWidthPx} className={`cell ${e.verdict}`} title={`${e.pitchPx.toFixed(1)} px between dots`}>
                    {verdictText[e.verdict]}
                    <small className="mono">{e.pitchPx.toFixed(1)} px</small>
                  </span>
                ))}
              </div>
            ))}
          </div>
          <p className="hint">Based on a 65° camera view. Pixels shown are the gap between dot centres; about 6 or more reads well. A rough guide until tested on real phones.</p>
        </Section>

        <Section title="Export" sub="print at 100%" open>
          <button type="button" className="btn primary block" disabled={!idOk} onClick={async () => download(new Uint8Array(await labelPdf(s)), `${fname}.pdf`, 'application/pdf')}>Download PDF</button>
          <div className="pair">
            <button type="button" className="btn" disabled={!idOk} onClick={() => download(svg, `${fname}.svg`, 'image/svg+xml')}>SVG</button>
            <button type="button" className="btn" disabled={!idOk} onClick={async () => download(new Uint8Array(await a4SheetPdf(s)), `${fname}-A4.pdf`, 'application/pdf')}>A4 test sheet</button>
          </div>
          <button type="button" className="btn ghost block" disabled={!idOk} onClick={() => download(handDrawSvg(s), `${fname}-handdraw.svg`, 'image/svg+xml')}>Hand-draw template</button>
          <p className="hint">Set the printer to “Actual size”, never “Fit to page”. The A4 sheet has a 100 mm bar to check the scale.</p>
        </Section>

        <Section title="Registry" sub="save this label" open>
          <label className="field">
            <span className="lbl">Name</span>
            <input value={name} placeholder="e.g. Shelf A3" onChange={(e) => setName(e.target.value)} />
          </label>
          <button type="button" className="btn block" disabled={!idOk} onClick={reg}>Save to Registry</button>
          {toast && <p className={toast.ok ? 'ok' : 'err'} role="status">{toast.text}</p>}
        </Section>
      </aside>
    </div>
  );
}
