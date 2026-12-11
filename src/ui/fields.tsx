import { useEffect, useState } from 'react';

/** Number input that keeps its own text while typing, so editing never fights the user. */
export function Num(props: { label: string; value: number; min?: number; max?: number; step?: number; unit?: string; onChange: (v: number) => void }) {
  const [txt, setTxt] = useState(String(props.value));
  useEffect(() => {
    if (Number(txt) !== props.value) setTxt(String(props.value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.value]);
  const input = (
      <span className="inp">
        <input
          inputMode="decimal"
          value={txt}
          onChange={(e) => {
            setTxt(e.target.value);
            const n = parseFloat(e.target.value.replace(',', '.'));
            if (Number.isFinite(n) && n >= (props.min ?? -Infinity) && n <= (props.max ?? Infinity)) props.onChange(n);
          }}
        />
        {props.unit && <em>{props.unit}</em>}
      </span>
  );
  if (!props.label) return input;
  return (
    <label className="field">
      <span>{props.label}</span>
      {input}
    </label>
  );
}

/** Number that can be automatic (null). */
export function AutoNum(props: { label: string; value: number | null; auto: number; min?: number; max?: number; unit?: string; onChange: (v: number | null) => void }) {
  const isAuto = props.value === null;
  return (
    <div className="field">
      <span>{props.label}</span>
      <span className="inp">
        {isAuto ? (
          <input disabled value={`${+props.auto.toFixed(3)} (auto)`} />
        ) : (
          <Num label="" value={props.value as number} min={props.min} max={props.max} onChange={props.onChange} />
        )}
        <button className="mini" onClick={() => props.onChange(isAuto ? +props.auto.toFixed(3) : null)}>
          {isAuto ? 'Edit' : 'Auto'}
        </button>
      </span>
    </div>
  );
}
