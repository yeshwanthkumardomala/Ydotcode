import type { ReactNode } from 'react';
const I = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);
export const IcoStudio = () => (<I><rect x="4" y="5" width="16" height="12" rx="1.5" /><path d="M4 20h16M8 8.5v.01M12 8.5v.01M16 8.5v.01M8 12v.01M12 12v.01M16 12v.01" /></I>);
export const IcoScan = () => (<I><path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16" /><circle cx="9" cy="10" r="1.2" /><circle cx="15" cy="10" r="1.2" /><circle cx="9" cy="15" r="1.2" /><circle cx="14" cy="14" r=".8" /></I>);
export const IcoLab = () => (<I><path d="M9 3h6M10 3v6L5 18.2A1.6 1.6 0 0 0 6.4 20.5h11.2a1.6 1.6 0 0 0 1.4-2.3L14 9V3M7.8 15h8.4" /></I>);
export const IcoRegistry = () => (<I><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M8 9h8M8 12h8M8 15h5" /></I>);
export const IcoInfo = () => (<I><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5M12 8v.01" /></I>);
export const IcoUpload = () => (<I><path d="M12 16V5M8 9l4-4 4 4M5 19h14" /></I>);
export const IcoPlus = () => (<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>);
export const IcoMinus = () => (<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M5 12h14" /></svg>);
export const Logo = () => (
  <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">
    <rect width="32" height="32" rx="7" fill="var(--ink)" />
    <g fill="#fff"><circle cx="8" cy="8" r="3.2" /><circle cx="24" cy="8" r="3.2" /><circle cx="8" cy="24" r="3.2" /><circle cx="24" cy="24" r="2" /><circle cx="16" cy="12" r="1.5" /><circle cx="13" cy="18" r="1.5" /><circle cx="19" cy="17" r="1.5" /></g>
  </svg>
);
