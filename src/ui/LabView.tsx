import { useEffect, useRef, useState } from 'react';
import { DEFAULT_BENCH, DEFAULT_SCENE, buildRandomModel, renderScene, runBench, type BenchConfig, type BenchResult } from '../lab/sim';
import { PROFILES } from '../engine/protocol';
import { Num } from './fields';

export function LabView() {
  const [cfg, setCfg] = useState<BenchConfig>({ ...DEFAULT_BENCH });
  const [res, setRes] = useState<BenchResult | null>(null);
  const [prog, setProg] = useState<[number, number] | null>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const set = (p: Partial<BenchConfig>) => setCfg((o) => ({ ...o, ...p }));

  const sample = (c: BenchConfig) => {
    const canvas = cv.current;
    if (!canvas) return;
    const w = c.width, h = c.height;
    const gray = renderScene(buildRandomModel(c.profileId, c.seed, { dotRel: c.dotRel, jitter: c.jitterMax / 2, sizeVar: c.sizeVarMax / 2 }), {
      ...DEFAULT_SCENE, width: w, height: h, pxPerPitch: (c.pxPerPitchMin + c.pxPerPitchMax) / 2, tiltXDeg: c.tiltMaxDeg / 2, blur: c.blurMax / 2, noise: c.noiseMax / 2, seed: c.seed,
    });
    canvas.width = w;
    canvas.height = h;
    const g = canvas.getContext('2d')!;
    const img = g.createImageData(w, h);
    for (let i = 0; i < w * h; i++) {
      img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = gray[i];
      img.data[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  };
  useEffect(() => sample(cfg), []); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async () => {
    setRes(null);
    setProg([0, 1]);
    sample(cfg);
    const r = await runBench(cfg, {}, (d, t) => setProg([d, t]));
    setRes(r);
    setProg(null);
  };

  return (
    <div className="grid">
      <section className="card">
        <h2>Lab — synthetic test bench</h2>
        <p className="hint">Simulates camera views (distance, tilt, blur, noise, hand-drawn errors) and runs the real scanner. Synthetic results are a guide only — real phones and real prints are the true test.</p>
        <label className="field">
          <span>Profile</span>
          <select value={cfg.profileId} onChange={(e) => set({ profileId: Number(e.target.value) })}>
            {PROFILES.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <Num label="Trials" value={cfg.trials} min={1} max={500} onChange={(v) => set({ trials: Math.round(v) })} />
        <div className="row2">
          <Num label="Frame width" unit="px" value={cfg.width} min={160} max={1920} onChange={(v) => set({ width: Math.round(v), height: Math.round((v * 3) / 4) })} />
          <Num label="Dot spacing min" unit="px" value={cfg.pxPerPitchMin} min={1} max={40} onChange={(v) => set({ pxPerPitchMin: v })} />
        </div>
        <div className="row2">
          <Num label="Dot spacing max" unit="px" value={cfg.pxPerPitchMax} min={1} max={40} onChange={(v) => set({ pxPerPitchMax: v })} />
          <Num label="Tilt max" unit="°" value={cfg.tiltMaxDeg} min={0} max={70} onChange={(v) => set({ tiltMaxDeg: v })} />
        </div>
        <div className="row2">
          <Num label="Blur max" value={cfg.blurMax} min={0} max={6} onChange={(v) => set({ blurMax: v })} />
          <Num label="Noise max" value={cfg.noiseMax} min={0} max={60} onChange={(v) => set({ noiseMax: v })} />
        </div>
        <div className="row2">
          <Num label="Hand-draw jitter" value={cfg.jitterMax} min={0} max={0.4} onChange={(v) => set({ jitterMax: v })} />
          <Num label="Dot size variation" value={cfg.sizeVarMax} min={0} max={0.6} onChange={(v) => set({ sizeVarMax: v })} />
        </div>
        <div className="btns">
          <button className="primary" disabled={!!prog} onClick={run}>{prog ? `Running ${prog[0]}/${prog[1]}` : 'Run bench'}</button>
          <button onClick={() => sample({ ...cfg, seed: cfg.seed + 1 }) /* preview only */}>New sample image</button>
        </div>
        {prog && <progress value={prog[0]} max={prog[1]} />}
      </section>
      <section className="card">
        <h2>Sample view</h2>
        <canvas ref={cv} className="sample" />
        <h2>Results</h2>
        {!res && <p className="hint">Run the bench to see results.</p>}
        {res && (
          <table className="tbl">
            <tbody>
              <tr><th>Read correctly</th><td>{res.correct} / {res.trials} ({((100 * res.correct) / res.trials).toFixed(0)}%)</td></tr>
              <tr><th>Wrong ID</th><td className={res.wrong ? 'v-too-small' : 'v-good'}>{res.wrong}</td></tr>
              <tr><th>Missed</th><td>{res.missed} {Object.keys(res.reasons).length ? `(${Object.entries(res.reasons).map(([k, v]) => `${k}: ${v}`).join(', ')})` : ''}</td></tr>
              <tr><th>False accepts (random dots)</th><td className={res.falseAccepts ? 'v-too-small' : 'v-good'}>{res.falseAccepts} / {res.falsePositiveTrials}</td></tr>
              <tr><th>Scan time</th><td>median {res.medianMs.toFixed(1)} ms · p95 {res.p95Ms.toFixed(1)} ms</td></tr>
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
