import { useEffect, useState, type ReactNode } from 'react';
import { IcoMinus, IcoPlus } from './icons';

/** Text-backed number input: keeps what the user is typing, commits valid values. */
export function NumInput(props: { value: number; min?: number; max?: number; onChange: (v: number) => void; label?: string; disabled?: boolean }) {
  const [txt, setTxt] = useState(String(props.value));
  useEffect(() => {
    if (Number(txt) !== props.value) setTxt(String(+props.value.toFixed(3)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.value]);
  const bad = txt !== '' && !(Number.isFinite(parseFloat(txt)) && parseFloat(txt) >= (props.min ?? -Infinity) && parseFloat(txt) <= (props.max ?? Infinity));
  return (
    <input
      className="num"
      aria-label={props.label}
      aria-invalid={bad}
      inputMode="decimal"
      disabled={props.disabled}
      value={txt}
      onChange={(e) => {
        setTxt(e.target.value);
        const n = parseFloat(e.target.value.replace(',', '.'));
        if (Number.isFinite(n) && n >= (props.min ?? -Infinity) && n <= (props.max ?? Infinity)) props.onChange(n);
      }}
      onBlur={() => setTxt(String(+props.value.toFixed(3)))}
    />
  );
}

/** − value + with a unit suffix. */
export function Stepper(props: { label: string; value: number; min: number; max: number; step?: number; unit?: string; onChange: (v: number) => void }) {
  const st = props.step ?? 1;
  const clamp = (v: number) => Math.min(props.max, Math.max(props.min, +v.toFixed(3)));
  return (
    <div className="stepper">
      <span className="lbl">{props.label}</span>
      <div className="ctl">
        <button type="button" aria-label={`Decrease ${props.label}`} onClick={() => props.onChange(clamp(props.value - st))}><IcoMinus /></button>
        <NumInput label={props.label} value={props.value} min={props.min} max={props.max} onChange={props.onChange} />
        {props.unit && <em>{props.unit}</em>}
        <button type="button" aria-label={`Increase ${props.label}`} onClick={() => props.onChange(clamp(props.value + st))}><IcoPlus /></button>
      </div>
    </div>
  );
}

/** Auto / manual value with slider. value === null means automatic. */
export function AutoSlider(props: { label: string; hint?: string; value: number | null; auto: number; min: number; max: number; step: number; unit: string; onChange: (v: number | null) => void }) {
  const manual = props.value !== null;
  const shown = manual ? (props.value as number) : props.auto;
  return (
    <div className="aslider">
      <div className="head">
        <span className="lbl">{props.label}</span>
        <span className="val mono">{+shown.toFixed(2)} {props.unit}</span>
        <div className="seg sm" role="group" aria-label={`${props.label} mode`}>
          <button type="button" aria-pressed={!manual} onClick={() => props.onChange(null)}>Auto</button>
          <button type="button" aria-pressed={manual} onClick={() => props.onChange(+props.auto.toFixed(2))}>Manual</button>
        </div>
      </div>
      <div className="body">
        <input type="range" aria-label={props.label} disabled={!manual} min={props.min} max={props.max} step={props.step} value={Math.min(props.max, Math.max(props.min, shown))} onChange={(e) => props.onChange(Number(e.target.value))} />
        <NumInput label={`${props.label} value`} disabled={!manual} value={shown} min={props.min / 2} max={props.max * 3} onChange={(v) => props.onChange(v)} />
      </div>
      {props.hint && <p className="hint">{props.hint}</p>}
    </div>
  );
}

export function Section(props: { title: string; sub?: string; open?: boolean; children: ReactNode }) {
  return (
    <details className="sect" open={props.open}>
      <summary>
        <span>{props.title}</span>
        {props.sub && <em>{props.sub}</em>}
      </summary>
      <div className="inner">{props.children}</div>
    </details>
  );
}

export function Stat(props: { value: ReactNode; label: string; tone?: 'ok' | 'warn' | 'bad' }) {
  return (
    <div className={`stat ${props.tone ?? ''}`}>
      <div className="v mono">{props.value}</div>
      <div className="l">{props.label}</div>
    </div>
  );
}
