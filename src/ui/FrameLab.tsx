import { useEffect, useRef, useState } from 'react';
import { DEFAULT_FRAME_BENCH, DEFAULT_FRAME_SCENE, renderFrameScene, runFrameBench, type FrameBenchConfig } from '../frame/sim';
import { resolveFrame } from '../frame/layout';
import { capacity } from '../frame/protocol';
import type { BenchResult } from '../lab/sim';
import { Section, Stat, Stepper } from './fields';

const SCENARIOS: { name: string; note: string; cfg: Partial<FrameBenchConfig> }[] = [
  { name: 'Phone, normal', note: 'card fills 40–75%', cfg: { cardFracMin: 0.4, cardFracMax: 0.75, tiltMaxDeg: 25, blurMax: 1, noiseMax: 6, clutter: 6 } },
  { name: 'Far away', note: 'card fills 22–35%', cfg: { cardFracMin: 0.22, cardFracMax: 0.35, tiltMaxDeg: 20, blurMax: 1, noiseMax: 6, clutter: 6 } },
  { name: 'Busy artwork', note: '16 extra marks on card', cfg: { cardFracMin: 0.4, cardFracMax: 0.75, tiltMaxDeg: 20, blurMax: 1, noiseMax: 6, clutter: 16 } },
  { name: 'Stress', note: 'tilt, blur, noise', cfg: { cardFracMin: 0.3, cardFracMax: 0.7, tiltMaxDeg: 40, blurMax: 2, noiseMax: 18, clutter: 8 } },
];

export function FrameLab() {
  const [cfg, setCfg] = useState<FrameBenchConfig>({ ...DEFAULT_FRAME_BENCH });
  const [scenario, setScenario] = useState(0);
  const [res, setRes] = useState<BenchResult | null>(null);
  const [prog, setProg] = useState<[number, number] | null>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const set = (p: Partial<FrameBenchConfig>) => setCfg((o) => ({ ...o, ...p }));

  const sample = (c: FrameBenchConfig, seed = c.seed) => {
    const canvas = cv.current;
    if (!canvas) return;
    const st = { ...c.settings, codeDots: c.codeDots, number: Math.floor(((seed * 9301) % 1000) / 1000 * capacity(c.codeDots).maxNumber) };
    const dots = resolveFrame(st).dots;
    const gray = renderFrameScene(dots, st.widthMm, st.heightMm, st.shape, {
      ...DEFAULT_FRAME_SCENE, width: c.width, height: c.height, cardFrac: (c.cardFracMin + c.cardFracMax) / 2, rotationDeg: (seed * 47) % 360,
      tiltXDeg: c.tiltMaxDeg / 2, tiltYDeg: -c.tiltMaxDeg / 3, blur: c.blurMax / 2, noise: c.noiseMax / 2, seed,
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
    setRes(await runFrameBench(cfg, {}, (d, t) => setProg([d, t])));
    setProg(null);
  };
  const rate = res ? Math.round((100 * res.correct) / res.trials) : null;

  return (
    <div className="labpage">
      <div className="labmain">
        <div className="callout">Simulated camera views of a card with corner dots and code dots, plus unrelated marks like artwork. Use it to compare settings, not as proof of real-world accuracy.</div>
        <div className="scenarios" role="radiogroup" aria-label="Test scenario">
          {SCENARIOS.map((s, i) => (
            <button key={s.name} type="button" role="radio" aria-checked={scenario === i} onClick={() => pick(i)}><strong>{s.name}</strong><small>{s.note}</small></button>
          ))}
        </div>
        <div className="runbar">
          <span className="hint">{cfg.codeDots + 4} dots on the card · scanner accepts {cfg.minCodeDots}+ code dots</span>
          <button type="button" className="btn primary" disabled={!!prog} onClick={run}>{prog ? `Running ${prog[0]} of ${prog[1]}` : 'Run test'}</button>
        </div>
        {prog && <progress value={prog[0]} max={prog[1]} aria-label="Test progress" />}
        <div className="stats">
          <Stat value={rate === null ? '—' : `${rate}%`} label="read correctly" tone={rate === null ? undefined : rate >= 90 ? 'ok' : rate >= 75 ? 'warn' : 'bad'} />
          <Stat value={res ? res.wrong : '—'} label="wrong numbers" tone={res ? (res.wrong ? 'bad' : 'ok') : undefined} />
          <Stat value={res ? res.falseAccepts : '—'} label={`false reads of ${cfg.falsePositiveTrials} random pictures`} tone={res ? (res.falseAccepts ? 'bad' : 'ok') : undefined} />
          <Stat value={res ? `${res.medianMs.toFixed(1)} ms` : '—'} label={res ? `median · slowest 5%: ${res.p95Ms.toFixed(1)} ms` : 'median scan time'} />
        </div>
        {res && res.missed > 0 && <p className="hint">Not read: {res.missed}. Cards partly out of view are skipped; these are cards that were fully in view.</p>}
        <figure className="samplefig">
          <canvas ref={cv} className="sample" aria-label="Example simulated camera frame" />
          <figcaption>Example frame <button type="button" className="btn ghost sm" onClick={() => sample(cfg, Math.floor(Math.random() * 1e6))}>Another example</button></figcaption>
        </figure>
      </div>
      <aside className="labside">
        <Section title="Conditions" sub="fine tune" open>
          <Stepper label="Trials" value={cfg.trials} min={5} max={500} step={5} onChange={(v) => set({ trials: Math.round(v) })} />
          <Stepper label="Total dots" value={cfg.codeDots + 4} min={5} max={10} step={1} onChange={(v) => set({ codeDots: Math.round(v) - 4, minCodeDots: Math.min(cfg.minCodeDots, Math.round(v) - 4) })} />
          <Stepper label="Fewest code dots accepted" value={cfg.minCodeDots} min={1} max={6} step={1} onChange={(v) => set({ minCodeDots: Math.round(v) })} />
          <Stepper label="Card size in picture, min" unit="%" value={Math.round(cfg.cardFracMin * 100)} min={10} max={95} step={5} onChange={(v) => set({ cardFracMin: v / 100 })} />
          <Stepper label="Card size in picture, max" unit="%" value={Math.round(cfg.cardFracMax * 100)} min={10} max={95} step={5} onChange={(v) => set({ cardFracMax: v / 100 })} />
          <Stepper label="Tilt, up to" unit="°" value={cfg.tiltMaxDeg} min={0} max={60} step={5} onChange={(v) => set({ tiltMaxDeg: v })} />
          <Stepper label="Blur, up to" value={cfg.blurMax} min={0} max={6} step={0.5} onChange={(v) => set({ blurMax: v })} />
          <Stepper label="Noise, up to" value={cfg.noiseMax} min={0} max={60} step={2} onChange={(v) => set({ noiseMax: v })} />
          <Stepper label="Extra marks on card" value={cfg.clutter} min={0} max={30} step={2} onChange={(v) => set({ clutter: Math.round(v) })} />
        </Section>
      </aside>
    </div>
  );
}
