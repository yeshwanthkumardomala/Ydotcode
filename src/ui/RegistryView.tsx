import { useMemo, useState } from 'react';
import { STATUSES, browserRegistry, type Status } from '../registry/store';
import { formatId } from '../engine/id';
import { download } from '../app/download';
import { Stat } from './fields';

const shown = (r: { id: string; kind?: string }): string => (r.kind === 'frame' ? `Card ${r.id.slice(1)}` : formatId(r.id));

export function RegistryView({ onCreate }: { onCreate: () => void }) {
  const reg = browserRegistry();
  const [, bump] = useState(0);
  const [msg, setMsg] = useState('');
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Status | 'all'>('all');
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const all = reg.list();
  const refresh = () => bump((n) => n + 1);
  const rows = useMemo(
    () => all.filter((r) => (filter === 'all' || r.status === filter) && (q === '' || `${r.id} ${shown(r)} ${r.name}`.toLowerCase().includes(q.toLowerCase()))),
    [all, q, filter],
  );
  const count = (s: Status) => all.filter((r) => r.status === s).length;

  return (
    <div className="regpage">
      <div className="stats">
        <Stat value={all.length} label="labels" />
        <Stat value={count('active')} label="active" tone="ok" />
        <Stat value={count('suspended') + count('expired')} label="suspended or expired" tone={count('suspended') + count('expired') ? 'warn' : undefined} />
        <Stat value={count('revoked')} label="revoked" tone={count('revoked') ? 'bad' : undefined} />
      </div>
      <div className="toolbar">
        <input type="search" placeholder="Search by ID or name" aria-label="Search labels" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="seg wrap" role="group" aria-label="Filter by status">
          {(['all', ...STATUSES] as const).map((s) => <button key={s} type="button" aria-pressed={filter === s} onClick={() => setFilter(s)}>{s === 'all' ? 'All' : s[0].toUpperCase() + s.slice(1)}</button>)}
        </div>
        <span className="spacer" />
        <button type="button" className="btn" onClick={() => download(reg.exportJson(), 'ydotcode-registry.json', 'application/json')}>Export</button>
        <label className="btn">
          Import
          <input type="file" accept="application/json,.json" hidden onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            try { const r = reg.importJson(await f.text()); setMsg(`Imported ${r.added} labels. ${r.skipped} already existed and were kept.`); }
            catch { setMsg('That file is not a YDOTCODE registry export.'); }
            refresh();
          }} />
        </label>
      </div>
      {msg && <p className="hint" role="status">{msg}</p>}
      <p className="hint">Stored in this browser only. Export to back it up or move it to another device.</p>

      {all.length === 0 ? (
        <div className="empty">
          <strong>No labels yet</strong>
          <p>Create a label in Studio and choose “Save to Registry” to track it here.</p>
          <button type="button" className="btn primary" onClick={onCreate}>Open Studio</button>
        </div>
      ) : rows.length === 0 ? (
        <div className="empty"><strong>No matches</strong><p>Try a different search or status filter.</p></div>
      ) : (
        <ul className="reglist">
          {rows.map((r) => (
            <li key={r.id} className="regrow">
              <div className="idcol"><span className="mono idtxt">{shown(r)}</span><span className="nm">{r.name}</span></div>
              <span className="dim mono">{r.widthMm} × {r.heightMm} mm</span>
              <label className={`statsel s-${r.status}`}>
                <span className="sr">Status of {shown(r)}</span>
                <select value={r.status} onChange={(e) => { reg.setStatus(r.id, e.target.value as Status); refresh(); }}>
                  {STATUSES.map((s) => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}
                </select>
              </label>
              {confirmId === r.id ? (
                <span className="confirm">
                  <button type="button" className="btn danger sm" onClick={() => { reg.remove(r.id); setConfirmId(null); refresh(); }}>Delete {shown(r)}</button>
                  <button type="button" className="btn ghost sm" onClick={() => setConfirmId(null)}>Cancel</button>
                </span>
              ) : (
                <button type="button" className="btn ghost sm" onClick={() => setConfirmId(r.id)}>Delete</button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
