import { useState } from 'react';
import { STATUSES, browserRegistry, type Status } from '../registry/store';
import { formatId } from '../engine/id';
import { download } from '../app/download';

export function RegistryView() {
  const reg = browserRegistry();
  const [, bump] = useState(0);
  const [msg, setMsg] = useState('');
  const rows = reg.list();
  const refresh = () => bump((n) => n + 1);
  return (
    <section className="card wide">
      <h2>Registry</h2>
      <p className="hint">Local to this browser (Draft 1 demo). Use Export to keep a copy or move it to another device. It is not a secure or shared database.</p>
      <div className="btns">
        <button onClick={() => download(reg.exportJson(), 'ydotcode-registry.json', 'application/json')}>Export JSON</button>
        <label className="btn">
          Import JSON
          <input
            type="file"
            accept="application/json,.json"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try {
                const r = reg.importJson(await f.text());
                setMsg(`Imported ${r.added}, skipped ${r.skipped} existing.`);
              } catch {
                setMsg('That file is not a YDOTCODE registry export.');
              }
              refresh();
            }}
          />
        </label>
      </div>
      {msg && <p className="hint">{msg}</p>}
      {rows.length === 0 ? (
        <p className="hint">No labels yet. Create one in Studio and press Save.</p>
      ) : (
        <div className="scroll">
          <table className="tbl">
            <thead>
              <tr><th>ID</th><th>Name</th><th>Size</th><th>Status</th><th></th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="mono">{formatId(r.id)}</td>
                  <td>{r.name}</td>
                  <td>{r.widthMm}×{r.heightMm}</td>
                  <td>
                    <select value={r.status} onChange={(e) => { reg.setStatus(r.id, e.target.value as Status); refresh(); }}>
                      {STATUSES.map((s) => <option key={s}>{s}</option>)}
                    </select>
                  </td>
                  <td>
                    <button className="mini" onClick={() => { if (confirm(`Delete ${formatId(r.id)}?`)) { reg.remove(r.id); refresh(); } }}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
