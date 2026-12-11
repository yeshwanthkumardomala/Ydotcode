import { useEffect, useRef, useState } from 'react';
import { CameraScanner, DEFAULT_SCAN_SETTINGS, camMessage, classifyCamError, scanFile, type ScanSettings } from '../app/scanner';
import type { ScanResult } from '../vision/scan';
import { DEFAULT_SCAN_OPTIONS } from '../vision/scan';
import { formatId } from '../engine/id';
import { PROFILES } from '../engine/protocol';
import { browserRegistry } from '../registry/store';
import { Num } from './fields';

interface Shown {
  res: ScanResult;
  w: number;
  h: number;
  at: number;
}
const reasonText: Record<string, string> = {
  'no-dots': 'No dots found. Move closer or add light.',
  'no-anchors': 'Corner dots not found. Show the whole marker in view.',
  'low-contrast': 'Too little contrast. Use more light or darker ink.',
  unreadable: 'Marker found but not readable. Hold steady, reduce glare.',
};

export function ScanView() {
  const video = useRef<HTMLVideoElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const scanner = useRef<CameraScanner | null>(null);
  const settings = useRef<ScanSettings>({ ...DEFAULT_SCAN_SETTINGS });
  const [on, setOn] = useState(false);
  const [err, setErr] = useState('');
  const [found, setFound] = useState<Shown | null>(null);
  const [status, setStatus] = useState('Camera off');
  const [dev, setDev] = useState(false);
  const [tick, setTick] = useState(0);
  const lastOk = useRef(0);
  const frames = useRef({ n: 0, t: performance.now(), fps: 0 });

  const draw = (res: ScanResult, w: number, h: number) => {
    const c = overlay.current;
    if (!c) return;
    c.width = w;
    c.height = h;
    const g = c.getContext('2d')!;
    g.clearRect(0, 0, w, h);
    g.lineWidth = Math.max(2, w / 300);
    g.strokeStyle = res.ok ? '#22c55e' : '#f59e0b';
    if (res.debug.quad) {
      g.beginPath();
      res.debug.quad.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.closePath();
      g.stroke();
    }
    g.fillStyle = 'rgba(56,189,248,.7)';
    for (const b of res.debug.blobs) {
      g.beginPath();
      g.arc(b.x, b.y, Math.max(2, b.r), 0, 7);
      g.fill();
    }
  };

  const onResult = (r: { result: ScanResult; w: number; h: number }) => {
    const f = frames.current;
    f.n++;
    const now = performance.now();
    if (now - f.t > 1000) {
      f.fps = Math.round((f.n * 1000) / (now - f.t));
      f.n = 0;
      f.t = now;
    }
    draw(r.result, r.w, r.h);
    if (r.result.ok) {
      lastOk.current = now;
      setFound({ res: r.result, w: r.w, h: r.h, at: Date.now() });
      setStatus('Read OK');
    } else if (now - lastOk.current > 1500) {
      setStatus(reasonText[r.result.reason ?? 'no-dots']);
    }
    setTick((t) => (t + 1) % 1000);
  };

  const start = async () => {
    setErr('');
    try {
      scanner.current ??= new CameraScanner(video.current!, () => settings.current, onResult);
      await scanner.current.start();
      setOn(true);
      setStatus('Looking for a marker…');
    } catch (e) {
      setErr(camMessage[classifyCamError(e)]);
      scanner.current?.dispose();
      scanner.current = null;
    }
  };
  const stop = () => {
    scanner.current?.stop();
    setOn(false);
    setStatus('Camera off');
  };
  useEffect(
    () => () => {
      scanner.current?.dispose();
      scanner.current = null;
    },
    [],
  );

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setErr('');
    try {
      const r = await scanFile(f, settings.current.opts);
      draw(r.result, r.w, r.h);
      if (r.result.ok) setFound({ res: r.result, w: r.w, h: r.h, at: Date.now() });
      else setErr(reasonText[r.result.reason ?? 'no-dots']);
    } catch {
      setErr('That image could not be read.');
    }
  };

  const rec = found?.res.id ? browserRegistry().get(found.res.id) : undefined;
  const q = found?.res.quality;
  void tick;

  return (
    <div className="grid">
      <section className="card">
        <h2>Scan</h2>
        <div className="cam">
          <video ref={video} playsInline muted />
          <canvas ref={overlay} />
          {!on && <div className="camoff">Camera is off</div>}
        </div>
        <div className="btns">
          {on ? <button onClick={stop}>Stop camera</button> : <button className="primary" onClick={start}>Start camera</button>}
          <label className="btn">
            Scan a photo
            <input type="file" accept="image/*" hidden onChange={(e) => onFile(e.target.files?.[0])} />
          </label>
        </div>
        <p className={`chip-status ${status === 'Read OK' ? 'ok' : ''}`}>
          {status}
          {on && frames.current.fps ? ` · ${frames.current.fps} fps` : ''}
        </p>
        {err && <p className="warn">{err}</p>}
        <p className="hint">Hold the phone 10–30 cm away, whole label in view, good light. Needs HTTPS (or localhost) for the camera.</p>
        <button className="link" onClick={() => setDev(!dev)}>
          {dev ? 'Hide' : 'Show'} developer tuning
        </button>
        {dev && (
          <div className="devbox">
            <Num label="Frame width" unit="px" value={settings.current.maxWidth} min={320} max={1920} onChange={(v) => (settings.current.maxWidth = v)} />
            <Num label="Min interval" unit="ms" value={settings.current.minIntervalMs} min={0} max={1000} onChange={(v) => (settings.current.minIntervalMs = v)} />
            <Num label="Threshold window ÷" value={settings.current.opts.windowDivisor ?? DEFAULT_SCAN_OPTIONS.windowDivisor} min={4} max={40} onChange={(v) => (settings.current.opts = { ...settings.current.opts, windowDivisor: v })} />
            <Num label="Min contrast" value={settings.current.opts.minContrast ?? DEFAULT_SCAN_OPTIONS.minContrast} min={0} max={120} onChange={(v) => (settings.current.opts = { ...settings.current.opts, minContrast: v })} />
            <label className="field">
              <span>Camera</span>
              <select defaultValue="environment" onChange={(e) => (settings.current.facing = e.target.value as 'user' | 'environment')}>
                <option value="environment">Back</option>
                <option value="user">Front / laptop</option>
              </select>
            </label>
            <p className="hint">Camera change applies at next start.</p>
          </div>
        )}
      </section>

      <section className="card">
        <h2>Result</h2>
        {!found && <p className="hint">Nothing read yet.</p>}
        {found && found.res.id && (
          <div className="result">
            <div className="big">{formatId(found.res.id)}</div>
            {rec ? (
              <p className={`badge s-${rec.status}`}>
                {rec.name} — {rec.status.toUpperCase()}
              </p>
            ) : (
              <p className="badge s-unknown">Not in this browser’s Registry</p>
            )}
            {q && (
              <table className="tbl">
                <tbody>
                  <tr><th>Profile</th><td>{PROFILES[q.profileId].name}</td></tr>
                  <tr><th>Dot spacing</th><td>{q.pitchPx.toFixed(1)} px</td></tr>
                  <tr><th>Corner dot</th><td>{q.anchorPx.toFixed(1)} px</td></tr>
                  <tr><th>Contrast</th><td>{q.contrast.toFixed(0)}</td></tr>
                  <tr><th>Errors fixed</th><td>{q.correctedBytes} of {q.parityBytes >> 1} max</td></tr>
                  <tr><th>Scan time</th><td>{found.res.timings.totalMs.toFixed(0)} ms</td></tr>
                </tbody>
              </table>
            )}
            {q?.warnings.map((w) => <p className="warn" key={w}>⚠ {w}</p>)}
            <button className="mini" onClick={() => navigator.clipboard?.writeText(found.res.id!)}>Copy ID</button>
          </div>
        )}
        <p className="hint">The scanner never guesses: if error correction fails, nothing is shown.</p>
      </section>
    </div>
  );
}
