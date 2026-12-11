import { useMemo, useState } from 'react';
import { DEFAULT_SETTINGS, resolveLayout, type LabelSettings } from '../engine/layout';
import { formatId, normalizeId, randomId } from '../engine/id';
import { PROFILES, cellCount, parityBytes } from '../engine/protocol';
import { labelSvg, handDrawSvg } from '../generator/svg';
import { labelPdf, a4SheetPdf } from '../generator/pdf';
import { estimateScan } from '../lab/sizeCalc';
import { browserRegistry, DuplicateIdError } from '../registry/store';
import { download } from '../app/download';
import { AutoNum, Num } from './fields';

const PRESETS: [string, number, number][] = [
  ['50 × 30 mm', 50, 30],
  ['40 × 25 mm', 40, 25],
  ['60 × 40 mm', 60, 40],
  ['70 × 50 mm', 70, 50],
  ['85 × 55 mm (card)', 85, 55],
];

export function Studio() {
  const [s, setS] = useState<LabelSettings>(() => ({ ...DEFAULT_SETTINGS, id: randomId() }));
  const [dev, setDev] = useState(false);
  const [name, setName] = useState('');
  const [msg, setMsg] = useState('');
  const set = (p: Partial<LabelSettings>) => setS((o) => ({ ...o, ...p }));

  const idOk = normalizeId(s.id) !== null;
  const layout = useMemo(() => resolveLayout(s), [s]);
  const svg = useMemo(() => (idOk ? labelSvg(s) : ''), [s, idOk]);
  const prof = PROFILES[s.profileId];
  const est = useMemo(
    () => [10, 20, 30].map((d) => [640, 1280, 1920].map((w) => estimateScan(layout, d, w))),
    [layout],
  );

  const reg = () => {
    try {
      browserRegistry().register({
        id: normalizeId(s.id)!,
        name: name.trim() || 'Untitled label',
        profileId: s.profileId,
        widthMm: s.widthMm,
        heightMm: s.heightMm,
        note: '',
      });
      setMsg('Saved to the Registry (this browser only).');
    } catch (e) {
      setMsg(e instanceof DuplicateIdError ? e.message : 'Could not save.');
    }
  };
  const fname = `ydotcode-${normalizeId(s.id) ?? 'label'}`;

  return (
    <div className="grid">
      <section className="card">
        <h2>Label</h2>
        <div className="chips">
          {PRESETS.map(([l, w, h]) => (
            <button key={l} className={s.widthMm === w && s.heightMm === h ? 'chip on' : 'chip'} onClick={() => set({ widthMm: w, heightMm: h })}>
              {l}
            </button>
          ))}
        </div>
        <div className="row2">
          <Num label="Width" unit="mm" value={s.widthMm} min={15} max={300} onChange={(v) => set({ widthMm: v })} />
          <Num label="Height" unit="mm" value={s.heightMm} min={10} max={300} onChange={(v) => set({ heightMm: v })} />
        </div>
        <label className="field">
          <span>Capacity profile</span>
          <select value={s.profileId} onChange={(e) => set({ profileId: Number(e.target.value) })}>
            {PROFILES.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <p className="hint">
          {cellCount(prof)} data cells, {parityBytes(prof)} error-correction bytes. More correction = more damage tolerated, but smaller dots on the same label.
        </p>
        <label className="field">
          <span>ID (8 characters)</span>
          <span className="inp">
            <input value={s.id} maxLength={9} onChange={(e) => set({ id: e.target.value.toUpperCase() })} aria-invalid={!idOk} />
            <button className="mini" onClick={() => set({ id: randomId() })}>
              Random
            </button>
          </span>
        </label>
        {!idOk && <p className="warn">ID must be 8 characters from 0-9 and A-Z (no I, L, O, U). Shown as {formatId('ABCD2345')}.</p>}

        <h3>Dots</h3>
        <AutoNum label="Dot spacing" unit="mm" value={s.pitchMm} auto={layout.pitchMm} min={0.4} max={20} onChange={(v) => set({ pitchMm: v })} />
        <AutoNum label="Dot size" unit="mm" value={s.dotMm} auto={layout.dotMm} min={0.15} max={15} onChange={(v) => set({ dotMm: v })} />
        <button className="link" onClick={() => setDev(!dev)}>
          {dev ? 'Hide' : 'Show'} developer tuning
        </button>
        {dev && (
          <div className="devbox">
            <AutoNum label="Corner dot size" unit="mm" value={s.anchorMm} auto={layout.anchorMm} min={0.2} max={20} onChange={(v) => set({ anchorMm: v })} />
            <AutoNum label="Alignment dot" unit="mm" value={s.alignMm} auto={layout.alignMm} min={0.15} max={15} onChange={(v) => set({ alignMm: v })} />
            <Num label="Margin" unit="mm" value={s.quietMm} min={0} max={20} onChange={(v) => set({ quietMm: v })} />
            <label className="check">
              <input type="checkbox" checked={s.outline} onChange={(e) => set({ outline: e.target.checked })} /> Cut-guide outline
            </label>
            <button className="mini" onClick={() => setS((o) => ({ ...DEFAULT_SETTINGS, id: o.id }))}>
              Reset to defaults
            </button>
          </div>
        )}
        {layout.warnings.map((w) => (
          <p className="warn" key={w}>
            ⚠ {w}
          </p>
        ))}
      </section>

      <section className="card">
        <h2>Preview (true size)</h2>
        <div className="preview" style={{ aspectRatio: `${s.widthMm}/${s.heightMm}` }}>
          {idOk ? <div dangerouslySetInnerHTML={{ __html: svg }} /> : <p className="hint">Enter a valid ID.</p>}
        </div>
        <p className="hint">
          Marker {layout.markerWidthMm.toFixed(1)} × {layout.markerHeightMm.toFixed(1)} mm · spacing {layout.pitchMm.toFixed(2)} mm · dots {layout.dotMm.toFixed(2)} mm · corner {layout.anchorMm.toFixed(2)} mm
        </p>
        <div className="btns">
          <button disabled={!idOk} onClick={() => download(svg, `${fname}.svg`, 'image/svg+xml')}>
            SVG
          </button>
          <button disabled={!idOk} onClick={async () => download(new Uint8Array(await labelPdf(s)), `${fname}.pdf`, 'application/pdf')}>
            PDF (label size)
          </button>
          <button disabled={!idOk} onClick={async () => download(new Uint8Array(await a4SheetPdf(s)), `${fname}-A4.pdf`, 'application/pdf')}>
            A4 sheet
          </button>
          <button disabled={!idOk} onClick={() => download(handDrawSvg(s), `${fname}-handdraw.svg`, 'image/svg+xml')}>
            Hand-draw template
          </button>
        </div>
        <p className="hint">Print at 100% / “Actual size” — never “fit to page”. The A4 sheet has a 100 mm scale bar to check.</p>

        <h3>Save to Registry</h3>
        <div className="inp">
          <input placeholder="Label name (optional)" value={name} onChange={(e) => setName(e.target.value)} />
          <button disabled={!idOk} onClick={reg}>
            Save
          </button>
        </div>
        {msg && <p className="hint">{msg}</p>}

        <h3>Will a phone read it? (estimate)</h3>
        <table className="tbl">
          <thead>
            <tr>
              <th></th>
              <th>640 px</th>
              <th>1280 px</th>
              <th>1920 px</th>
            </tr>
          </thead>
          <tbody>
            {est.map((row, i) => (
              <tr key={i}>
                <th>{[10, 20, 30][i]} cm</th>
                {row.map((e) => (
                  <td key={e.frameWidthPx} className={`v-${e.verdict}`} title={`${e.pitchPx.toFixed(1)} px per dot spacing`}>
                    {e.verdict === 'good' ? 'good' : e.verdict === 'marginal' ? 'marginal' : e.verdict === 'too-big' ? 'too big' : 'too small'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="hint">Assumes a 65° camera view. “Too big” = label does not fit in view at that distance. Provisional — confirm with real phones.</p>
      </section>
    </div>
  );
}
