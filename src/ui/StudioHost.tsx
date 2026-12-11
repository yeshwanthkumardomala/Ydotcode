import { useState } from 'react';
import { Studio } from './Studio';
import { FrameStudio } from './FrameStudio';

/** Two label styles, both kept mounted so each keeps its settings when you switch. */
export function StudioHost() {
  const [mode, setMode] = useState<'cluster' | 'frame'>('cluster');
  return (
    <div>
      <div className="seg modeseg" role="group" aria-label="Label style">
        <button type="button" aria-pressed={mode === 'cluster'} onClick={() => setMode('cluster')}>Dot cluster</button>
        <button type="button" aria-pressed={mode === 'frame'} onClick={() => setMode('frame')}>Card frame (5–10 dots)</button>
      </div>
      <div hidden={mode !== 'cluster'}><Studio /></div>
      <div hidden={mode !== 'frame'}><FrameStudio /></div>
    </div>
  );
}
