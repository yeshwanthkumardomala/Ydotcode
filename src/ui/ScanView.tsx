import { useEffect, useRef, useState } from 'react';
import { CameraScanner, DEFAULT_SCAN_SETTINGS, camMessage, classifyCamError, scanFile, type ScanSettings } from '../app/scanner';
import { DEFAULT_SCAN_OPTIONS, type ScanResult } from '../vision/scan';
import type { FrameResult } from '../frame/scan';
import { cardId } from '../frame/layout';
import { formatCard } from '../frame/protocol';
import { formatId } from '../engine/id';
import { PROFILES } from '../engine/protocol';
import { browserRegistry } from '../registry/store';
import { Section, Stepper } from './fields';
import { IcoUpload } from './icons';

interface Read {
  id: string; // registry id: 8-character ID, or F0482 for a card
  kind: 'cluster' | 'frame';
  at: number;
  res?: ScanResult;
  frame?: FrameResult;
}
const shownId = (r: Read): string => (r.kind === 'frame' ? `Card ${formatCard(r.frame!.number!)}` : formatId(r.id));
const frameHint: Record<string, string> = {
  'no-dots': 'No dots found. Move closer or add light.',
  'no-corners': 'Card corners not found. Keep the whole card in view.',
  'low-contrast': 'Not enough contrast. Add light or use darker ink.',
  unreadable: 'Card found but unreadable. Hold steady and reduce glare.',
};
const hint: Record<string, string> = {
  'no-dots': 'No dots found. Move closer or add light.',
  'no-anchors': 'Corner dots not found. Keep the whole label in view.',
  'low-contrast': 'Not enough contrast. Add light or use darker ink.',
  unreadable: 'Label found but unreadable. Hold steady and reduce glare.',
};

export function ScanView({ active }: { active: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const scanner = useRef<CameraScanner | null>(null);
  const settings = useRef<ScanSettings>({ ...DEFAULT_SCAN_SETTINGS, opts: {} });
  const lastOk = useRef(0);
  const fps = useRef({ n: 0, t: performance.now(), v: 0 });
  const [on, setOn] = useState(false);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('Camera is off');
  const [state, setState] = useState<'off' | 'search' | 'ok'>('off');
  const [reads, setReads] = useState<Read[]>([]);
  const [fpsShow, setFpsShow] = useState(0);
  const [flash, setFlash] = useState(0);
  const [photo, setPhoto] = useState<string | null>(null);
  const [, force] = useState(0);

  const draw = (res: { ok: boolean; debug: ScanResult['debug'] }, w: number, h: number) => {
    const c = overlay.current;
    if (!c) return;
    c.width = w;
    c.height = h;
    const g = c.getContext('2d')!;
    g.clearRect(0, 0, w, h);
    g.lineWidth = Math.max(2, w / 260);
    g.strokeStyle = res.ok ? '#22c55e' : '#fbbf24';
    if (res.debug.quad) {
      g.beginPath();
      res.debug.quad.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.closePath();
      g.stroke();
    }
    g.fillStyle = 'rgba(96,165,250,.75)';
    for (const b of res.debug.blobs) {
      g.beginPath();
      g.arc(b.x, b.y, Math.max(2, b.r), 0, 7);
      g.fill();
    }
  };

  const streak = useRef({ id: '', n: 0 });
  const accept = (x: Omit<Read, 'at'>) => {
    setReads((r) => [{ ...x, at: Date.now() }, ...r.filter((y) => y.id !== x.id)].slice(0, 6));
  };

  const onResult = (r: { result: ScanResult; frame?: FrameResult; w: number; h: number }) => {
    const f = fps.current;
    f.n++;
    const now = performance.now();
    if (now - f.t > 1000) {
      f.v = Math.round((f.n * 1000) / (now - f.t));
      f.n = 0;
      f.t = now;
      setFpsShow(f.v);
    }
    const fr = r.frame;
    draw(fr && fr.ok ? fr : r.result, r.w, r.h);
    if (r.result.ok) {
      if (now - lastOk.current > 1500) setFlash((n) => n + 1);
      lastOk.current = now;
      accept({ id: r.result.id!, kind: 'cluster', res: r.result });
      setState('ok');
      setMsg('Read');
    } else if (fr && fr.ok) {
      // A card number has a short check, so ask for the same number in consecutive pictures.
      const key = cardId(fr.number!);
      const sk = streak.current;
      sk.n = sk.id === key ? sk.n + 1 : 1;
      sk.id = key;
      const need = fr.quality?.weak ? 4 : 2;
      if (sk.n >= need) {
        if (now - lastOk.current > 1500) setFlash((n) => n + 1);
        lastOk.current = now;
        accept({ id: key, kind: 'frame', frame: fr });
        setState('ok');
        setMsg('Read');
      } else if (now - lastOk.current > 1500) {
        setState('search');
        setMsg('Checking…');
      }
    } else if (now - lastOk.current > 1500) {
      streak.current = { id: '', n: 0 };
      setState('search');
      setMsg(r.result.reason === 'no-dots' && fr ? frameHint[fr.reason ?? 'no-dots'] : hint[r.result.reason ?? 'no-dots']);
    }
  };

  const start = async () => {
    setErr('');
    setPhoto(null);
    try {
      scanner.current ??= new CameraScanner(video.current!, () => settings.current, onResult);
      await scanner.current.start();
      setOn(true);
      setState('search');
      setMsg('Point at a label');
    } catch (e) {
      setErr(camMessage[classifyCamError(e)]);
      scanner.current?.dispose();
      scanner.current = null;
    }
  };
  const stop = () => {
    scanner.current?.stop();
    setOn(false);
    setState('off');
    setMsg('Camera is off');
  };
  useEffect(() => {
    if (!active && on) stop(); // never leave the camera running in the background
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);
  useEffect(() => () => { scanner.current?.dispose(); scanner.current = null; }, []);

  const onFile = async (f?: File) => {
    if (!f) return;
    setErr('');
    setPhoto((old) => { if (old) URL.revokeObjectURL(old); return URL.createObjectURL(f); });
    try {
      const r = await scanFile(f, settings.current.opts, 1600, settings.current.minCodeDots);
      draw(r.frame && r.frame.ok ? r.frame : r.result, r.w, r.h);
      if (r.result.ok) { accept({ id: r.result.id!, kind: 'cluster', res: r.result }); setState('ok'); setMsg('Read from photo'); }
      else if (r.frame?.ok) { accept({ id: cardId(r.frame.number!), kind: 'frame', frame: r.frame }); setState('ok'); setMsg('Read from photo'); }
      else setErr(r.frame && r.result.reason === 'no-dots' ? frameHint[r.frame.reason ?? 'no-dots'] : hint[r.result.reason ?? 'no-dots']);
    } catch {
      setErr('That image could not be opened. Try a JPG or PNG photo.');
    }
  };

  const cur = reads[0];
  const q = cur?.res?.quality;
  const fq = cur?.frame?.quality;
  const rec = cur ? browserRegistry().get(cur.id) : undefined;
  const setOpt = (o: Partial<ScanSettings['opts']>) => { settings.current.opts = { ...settings.current.opts, ...o }; force((n) => n + 1); };

  return (
    <div className="scanpage">
      <div className="camcol">
        <div className={`viewfinder ${state}`} key={flash}>
          <video ref={video} playsInline muted />
          {photo && !on && <img className="photo" src={photo} alt="Photo being scanned" />}
          <canvas ref={overlay} />
          <div className="reticle" aria-hidden="true"><i /><i /><i /><i /></div>
          <div className={`statuspill ${state}`} role="status" aria-live="polite"><b />{msg}</div>
          {on && fpsShow > 0 && <div className="fps mono">{fpsShow} fps</div>}
          {!on && !photo && <div className="camoff"><p>Camera is off</p><small>Hold the phone 10–30 cm from the label.</small></div>}
        </div>
        <div className="camctl">
          <label className="btn icon" title="Scan a photo from your gallery">
            <IcoUpload /><span>Photo</span>
            <input type="file" accept="image/*" hidden onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
          {on ? <button type="button" className="shutter stop" onClick={stop} aria-label="Stop camera"><i /></button> : <button type="button" className="shutter" onClick={start} aria-label="Start camera"><i /></button>}
          <span className="spacer" />
        </div>
        {err && <p className="err" role="alert">{err}</p>}
        <p className="hint center">The camera needs HTTPS. Keep the whole label in view and well lit.</p>
      </div>

      <div className="rescol">
        <div className="resultcard">
          {!cur ? (
            <div className="emptyres"><strong>No label read yet</strong><p>Start the camera and point it at a YDOTCODE label, or choose a photo.</p></div>
          ) : (
            <>
              <div className="idbig mono">{shownId(cur)}</div>
              <div className={`status s-${rec ? rec.status : 'unknown'}`}>{rec ? `${rec.name} · ${rec.status}` : 'Not in this browser’s Registry'}</div>
              <button type="button" className="btn ghost" onClick={() => navigator.clipboard?.writeText(cur.kind === 'frame' ? formatCard(cur.frame!.number!) : cur.id)}>Copy {cur.kind === 'frame' ? 'number' : 'ID'}</button>
              {q && (
                <dl className="facts">
                  <div><dt>Profile</dt><dd>{PROFILES[q.profileId].name}</dd></div>
                  <div><dt>Dot spacing</dt><dd className="mono">{q.pitchPx.toFixed(1)} px</dd></div>
                  <div><dt>Contrast</dt><dd className="mono">{q.contrast.toFixed(0)}</dd></div>
                  <div><dt>Errors fixed</dt><dd className="mono">{q.correctedBytes}</dd></div>
                  <div><dt>Scan time</dt><dd className="mono">{cur.res!.timings.totalMs.toFixed(0)} ms</dd></div>
                </dl>
              )}
              {fq && (
                <dl className="facts">
                  <div><dt>Style</dt><dd>Card frame</dd></div>
                  <div><dt>Dots</dt><dd className="mono">{4 + fq.codeDots}</dd></div>
                  <div><dt>Corner dot</dt><dd className="mono">{fq.cornerPx.toFixed(1)} px</dd></div>
                  <div><dt>Contrast</dt><dd className="mono">{fq.contrast.toFixed(0)}</dd></div>
                  <div><dt>Scan time</dt><dd className="mono">{cur.frame!.timings.totalMs.toFixed(0)} ms</dd></div>
                </dl>
              )}
              {fq?.weak && <p className="notes warn">Only {fq.codeDots} code dot{fq.codeDots > 1 ? 's' : ''}: this number has a weak check and could be a misread. Confirm it in the Registry.</p>}
              {fq?.warnings.map((w) => <p className="notes warn" key={w}>{w}</p>)}
              {q?.warnings.map((w) => <p className="notes warn" key={w}>{w}</p>)}
            </>
          )}
        </div>
        {reads.length > 1 && (
          <div className="history">
            <h3>Recent reads</h3>
            <ul>
              {reads.slice(1).map((r) => (
                <li key={r.id}><span className="mono">{shownId(r)}</span><time>{new Date(r.at).toLocaleTimeString()}</time></li>
              ))}
            </ul>
          </div>
        )}
        <Section title="Scanner tuning" sub="developer">
          <Stepper label="Frame width" unit="px" value={settings.current.maxWidth} min={320} max={1920} step={160} onChange={(v) => { settings.current.maxWidth = v; force((n) => n + 1); }} />
          <Stepper label="Min interval" unit="ms" value={settings.current.minIntervalMs} min={0} max={1000} step={20} onChange={(v) => { settings.current.minIntervalMs = v; force((n) => n + 1); }} />
          <Stepper label="Threshold window ÷" value={settings.current.opts.windowDivisor ?? DEFAULT_SCAN_OPTIONS.windowDivisor} min={4} max={40} step={1} onChange={(v) => setOpt({ windowDivisor: v })} />
          <Stepper label="Min contrast" value={settings.current.opts.minContrast ?? DEFAULT_SCAN_OPTIONS.minContrast} min={0} max={120} step={5} onChange={(v) => setOpt({ minContrast: v })} />
          <Stepper label="Fewest card code dots accepted" value={settings.current.minCodeDots} min={1} max={6} step={1} onChange={(v) => { settings.current.minCodeDots = Math.round(v); force((n) => n + 1); }} />
          <p className="hint">Cards with only 1–2 code dots have a very weak check. Lower this only for testing.</p>
          <div className="seg" role="group" aria-label="Camera">
            <button type="button" aria-pressed={settings.current.facing === 'environment'} onClick={() => { settings.current.facing = 'environment'; force((n) => n + 1); }}>Back camera</button>
            <button type="button" aria-pressed={settings.current.facing === 'user'} onClick={() => { settings.current.facing = 'user'; force((n) => n + 1); }}>Front / laptop</button>
          </div>
          <p className="hint">Camera choice applies the next time you start it.</p>
        </Section>
      </div>
    </div>
  );
}
