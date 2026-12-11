import { useEffect, useState, type ReactNode } from 'react';
import { StudioHost } from './StudioHost';
import { ScanView } from './ScanView';
import { LabView } from './LabView';
import { RegistryView } from './RegistryView';
import { About } from './About';
import { IcoInfo, IcoLab, IcoRegistry, IcoScan, IcoStudio, Logo } from './icons';

const TABS: { k: string; label: string; icon: ReactNode }[] = [
  { k: 'studio', label: 'Studio', icon: <IcoStudio /> },
  { k: 'scan', label: 'Scan', icon: <IcoScan /> },
  { k: 'lab', label: 'Lab', icon: <IcoLab /> },
  { k: 'registry', label: 'Registry', icon: <IcoRegistry /> },
  { k: 'about', label: 'About', icon: <IcoInfo /> },
];
const fromHash = (): string => {
  const h = location.hash.replace('#', '');
  return TABS.some((t) => t.k === h) ? h : 'studio';
};

export function App() {
  const [tab, setTab] = useState(fromHash);
  useEffect(() => {
    const f = () => setTab(fromHash());
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  const go = (k: string) => {
    location.hash = k;
    setTab(k);
    scrollTo({ top: 0 });
  };
  const title = TABS.find((t) => t.k === tab)!.label;
  return (
    <div className="shell">
      <nav className="nav" aria-label="Sections">
        <div className="mark"><Logo /><span>YDOTCODE</span></div>
        {TABS.map((t) => (
          <button key={t.k} type="button" className="navbtn" aria-current={tab === t.k ? 'page' : undefined} onClick={() => go(t.k)}>
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
        <span className="draft">Draft 1</span>
      </nav>
      <div className="content">
        <header className="bar">
          <h1>{title}</h1>
          <span className="pill">Experimental</span>
        </header>
        <main>
          {/* All screens stay mounted so settings and results survive tab changes. */}
          <section hidden={tab !== 'studio'}><StudioHost /></section>
          <section hidden={tab !== 'scan'}><ScanView active={tab === 'scan'} /></section>
          <section hidden={tab !== 'lab'}><LabView /></section>
          <section hidden={tab !== 'registry'}>{tab === 'registry' && <RegistryView onCreate={() => go('studio')} />}</section>
          <section hidden={tab !== 'about'}><About /></section>
        </main>
      </div>
    </div>
  );
}
