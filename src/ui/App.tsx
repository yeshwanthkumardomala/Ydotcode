import { useEffect, useState } from 'react';
import { Studio } from './Studio';
import { ScanView } from './ScanView';
import { LabView } from './LabView';
import { RegistryView } from './RegistryView';
import { About } from './About';

const TABS = [
  ['studio', 'Studio'],
  ['scan', 'Scan'],
  ['lab', 'Lab'],
  ['registry', 'Registry'],
  ['about', 'About'],
] as const;
type Tab = (typeof TABS)[number][0];

const fromHash = (): Tab => {
  const h = location.hash.replace('#', '') as Tab;
  return TABS.some((t) => t[0] === h) ? h : 'studio';
};

export function App() {
  const [tab, setTab] = useState<Tab>(fromHash);
  useEffect(() => {
    const f = () => setTab(fromHash());
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  const go = (t: Tab) => {
    location.hash = t;
    setTab(t);
  };
  return (
    <div className="app">
      <header className="top">
        <div className="brand">
          YDOTCODE <span className="tag">draft 1 · experimental</span>
        </div>
        <nav className="tabs" role="tablist">
          {TABS.map(([k, label]) => (
            <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => go(k)}>
              {label}
            </button>
          ))}
        </nav>
      </header>
      <main>
        {tab === 'studio' && <Studio />}
        {tab === 'scan' && <ScanView />}
        {tab === 'lab' && <LabView />}
        {tab === 'registry' && <RegistryView />}
        {tab === 'about' && <About />}
      </main>
    </div>
  );
}
