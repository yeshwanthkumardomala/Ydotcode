import { useEffect, useMemo, useRef, useState } from 'react';

const R = 24; // ruler thickness (px)

function Ruler({ lengthMm, ppm, vertical }: { lengthMm: number; ppm: number; vertical?: boolean }) {
  const len = lengthMm * ppm;
  const ticks = [];
  const minor = ppm >= 3.2;
  for (let i = 0; i <= Math.floor(lengthMm); i++) {
    const major = i % 10 === 0;
    const mid = i % 5 === 0;
    if (!major && !mid && !minor) continue;
    const p = i * ppm;
    const t = major ? 12 : mid ? 8 : 4;
    ticks.push(vertical ? <line key={i} x1={R} x2={R - t} y1={p} y2={p} /> : <line key={i} y1={R} y2={R - t} x1={p} x2={p} />);
    if (major && i > 0 && i < lengthMm - 3)
      ticks.push(
        vertical ? (
          <text key={`t${i}`} x={R - 14} y={p + 3} textAnchor="end">{i}</text>
        ) : (
          <text key={`t${i}`} x={p + 3} y={R - 14}>{i}</text>
        ),
      );
  }
  return (
    <svg className="ruler" width={vertical ? R : len + 1} height={vertical ? len + 1 : R} aria-hidden="true">
      {ticks}
      <text className="unit" x={vertical ? R - 14 : len - 2} y={vertical ? len - 3 : R - 14} textAnchor="end">{lengthMm} mm</text>
    </svg>
  );
}

/** True-scale label preview with millimetre rulers. */
export function LabelCanvas({ svg, wMm, hMm, backdrop }: { svg: string; wMm: number; hMm: number; backdrop?: string | null }) {
  const box = useRef<HTMLDivElement>(null);
  const [cw, setCw] = useState(480);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver((e) => setCw(e[0].contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const narrow = typeof window !== 'undefined' && window.innerWidth < 880;
  const maxH = typeof window !== 'undefined' ? Math.max(150, window.innerHeight * (narrow ? 0.27 : 0.5)) : 400;
  const ppm = Math.max(0.8, Math.min((cw - R - 36) / wMm, (maxH - R) / hMm, 18));
  const pw = wMm * ppm;
  const ph = hMm * ppm;
  const html = useMemo(() => svg.replace(/width="[^"]*"/, `width="${pw}"`).replace(/height="[^"]*"/, `height="${ph}"`), [svg, pw, ph]);
  return (
    <div className="stage" ref={box}>
      <div className="bench" style={{ gridTemplateColumns: `${R}px ${pw}px`, gridTemplateRows: `${R}px ${ph}px` }}>
        <div />
        <Ruler lengthMm={wMm} ppm={ppm} />
        <Ruler lengthMm={hMm} ppm={ppm} vertical />
        <div className="paper" style={backdrop ? { backgroundImage: `url(${backdrop})`, backgroundSize: '100% 100%' } : undefined} role="img" aria-label={`Label ${wMm} by ${hMm} millimetres`} dangerouslySetInnerHTML={{ __html: html || '' }} />
      </div>
    </div>
  );
}
