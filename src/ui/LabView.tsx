import { useEffect, useRef, useState } from 'react';
import { DEFAULT_BENCH, DEFAULT_SCENE, buildRandomModel, renderScene, runBench, type BenchConfig, type BenchResult } from '../lab/sim';
import { PROFILES } from '../engine/protocol';
import { Section, Stat, Stepper } from './fields';
import { FrameLab } from './FrameLab';

const SCENARIOS: { name: string; note: string; cfg: Partial<BenchConfig> }[] = [
  { name: 'Phone, normal', note: '640 px, slight tilt', cfg: { width: 640, height: 480, pxPerPitchMin: 6, pxPerPitchMax: 12, tiltMaxDeg: 25, blurMax: 1, noiseMax: 6, jitterMax: 0, sizeVarMax: 0 } },
  { name: 'Far / small', note: '4–6 px per dot', cfg: { width: 640, height: 480, pxPerPitchMin: 4, pxPerPitchMax: 6, tiltMaxDeg: 20, blurMax: 1, noiseMax: 6, jitterMax: 0, sizeVarMax: 0 } },
  { name: 'Hand-drawn', note: 'uneven dots', cfg: { width: 640, height: 480, pxPerPitchMin: 6, pxPerPitchMax: 12, tiltMaxDeg: 20, blurMax: 1, noiseMax: 6, jitterMax: 0.08, sizeVarMax: 0.25 } },
  { name: 'Stress', note: 'tilt, blur, noise', cfg: { width: 640, height: 480, pxPerPitchMin: 5, pxPerPitchMax: 9, tiltMaxDeg: 40, blurMax: 2, noiseMax: 18, jitterMax: 0, sizeVarMax: 0 } },
];

export function LabView() {
  const [mode, setMode] = useState<'cluster' | 'frame'>('cluster');
  const [cfg, setCfg] = useState<BenchConfig>({ ...DEFAULT_BENCH });
  const [scenario, setScenario] = useState(0);
  const [res, setRes] = useState<BenchResult | null>(null);
  const [prog, setProg] = useState<[number, number] | null>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const set = (p: Partial<BenchConfig>) => setCfg((o) => ({ ...o, ...p }));

  const sample = (c: BenchConfig, seed = c.seed) => {
    const canvas = cv.current;
    if (!canvas) return;
    const gray = renderScene(buildRandomModel(c.profileId, seed, { dotRel: c.dotRel, jitter: c.jitterMax / 2, sizeVar: c.sizeVarMax / 2 }), {
      ...DEFAULT_SCENE, width: c.width, height: c.height, pxPerPitch: (c.pxPerPitchMin + c.pxPerPitchMax) / 2, tiltXDeg: c.tiltMaxDeg / 2, blur: c.blurMax / 2, noise: c.noiseMax / 2, seed,
    });
    canvas.width = c.width;
    canvas.height = c.height;
    const g = canvas.getContext('2d')!;
    const img = g.createImageData(c.width, c.height);
    for (let i = 0; i < c.width * c.height; i++) {
      img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = gray[i];
      img.data[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  };
  useEffect(() => sample(cfg), []); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = (i: number) => {
    setScenario(i);
    const c = { ...cfg, ...SCENARIOS[i].cfg };
    setCfg(c);
    setRes(null);
    sample(c);
  };
  const run = async () => {
    setRes(null);
    setProg([0, 1]);
    sample(cfg);
    setRes(await runBench(cfg, {}, (d, t) => setProg([d, t])));
    setProg(null);
  };
  const rate = res ? Math.round((100 * res.correct) / res.trials) : null;

  const modeSeg = (
    <div className="seg modeseg" role="group" aria-label="What to test">
      <button type="button" aria-pressed={mode === 'cluster'} onClick={() => setMode('cluster')}>Dot cluster</button>
      <button type="button" aria-pressed={mode === 'frame'} onClick={() => setMode('frame')}>Card frame</button>
    </div>
  );
  return (
    <div>
      {modeSeg}
      <div hidden={mode !== 'frame'}><FrameLab /></div>
      <div hidden={mode !== 'cluster'}>
    <div className="labpage">
      <div className="labmain">
        <div className="callout">Simulated camera views run through the real scanner. Use this to compare settings, not as proof of real-world accuracy.</div>
        <div className="scenarios" role="radiogroup" aria-label="Test scenario">
          {SCENARIOS.map((s, i) => (
            <button key={s.name} type="button" role="radio" aria-checked={scenario === i} onClick={() => pick(i)}>
              <strong>{s.name}</strong><small>{s.note}</small>
            </button>
          ))}
        </div>
        <div className="runbar">
          <label className="field inline">
            <span className="lbl">Profile</span>
            <select value={cfg.profileId} onChange={(e) => set({ profileId: Number(e.target.value) })}>
              {PROFILES.map((p) => <option key={p.id} value={p.id}>{p.name.replace(/\s*\(.*\)/, '')} ({p.dataCols} × {p.dataRows})</option>)}
            </select>
          </label>
          <button type="button" className="btn primary" disabled={!!prog} onClick={run}>{prog ? `Running ${prog[0]} of ${prog[1]}` : 'Run test'}</button>
        </div>
        {prog && <progress value={prog[0]} max={prog[1]} aria-label="Test progress" />}
        <div className="stats">
          <Stat value={rate === null ? '—' : `${rate}%`} label="read correctly" tone={rate === null ? undefined : rate >= 95 ? 'ok' : rate >= 80 ? 'warn' : 'bad'} />
          <Stat value={res ? res.wrong : '—'} label="wrong IDs" tone={res ? (res.wrong ? 'bad' : 'ok') : undefined} />
          <Stat value={res ? res.falseAccepts : '—'} label={`false reads of ${cfg.falsePositiveTrials} random labels`} tone={res ? (res.falseAccepts ? 'bad' : 'ok') : undefined} />
          <Stat value={res ? `${res.medianMs.toFixed(1)} ms` : '—'} label={res ? `median · slowest 5%: ${res.p95Ms.toFixed(1)} ms` : 'median scan time'} />
        </div>
        {res && res.missed > 0 && (
          <p className="hint">Missed {res.missed}: {Object.entries(res.reasons).map(([k, v]) => `${k.replace('-', ' ')} (${v})`).join(', ')}.</p>
        )}
        <figure className="samplefig">
          <canvas ref={cv} className="sample" aria-label="Example simulated camera frame" />
          <figcaption>
            Example frame
            <button type="button" className="btn ghost sm" onClick={() => sample(cfg, Math.floor(Math.random() * 1e6))}>Another example</button>
          </figcaption>
        </figure>
      </div>
      <aside className="labside">
        <Section title="Conditions" sub="fine tune" open>
          <Stepper label="Trials" value={cfg.trials} min={5} max={500} step={5} onChange={(v) => set({ trials: Math.round(v) })} />
          <Stepper label="Dot gap, min" unit="px" value={cfg.pxPerPitchMin} min={2} max={40} step={0.5} onChange={(v) => set({ pxPerPitchMin: v })} />
          <Stepper label="Dot gap, max" unit="px" value={cfg.pxPerPitchMax} min={2} max={40} step={0.5} onChange={(v) => set({ pxPerPitchMax: v })} />
          <Stepper label="Tilt, up to" unit="°" value={cfg.tiltMaxDeg} min={0} max={70} step={5} onChange={(v) => set({ tiltMaxDeg: v })} />
          <Stepper label="Blur, up to" value={cfg.blurMax} min={0} max={6} step={0.5} onChange={(v) => set({ blurMax: v })} />
          <Stepper label="Noise, up to" value={cfg.noiseMax} min={0} max={60} step={2} onChange={(v) => set({ noiseMax: v })} />
          <Stepper label="Hand-drawn jitter" value={cfg.jitterMax} min={0} max={0.4} step={0.02} onChange={(v) => set({ jitterMax: v })} />
          <Stepper label="Dot size variation" value={cfg.sizeVarMax} min={0} max={0.6} step={0.05} onChange={(v) => set({ sizeVarMax: v })} />
          <Stepper label="Frame width" unit="px" value={cfg.width} min={160} max={1920} step={160} onChange={(v) => set({ width: Math.round(v), height: Math.round((v * 3) / 4) })} />
        </Section>
      </aside>
    </div>
      </div>
    </div>
  );
}
