import { useEffect, useRef } from 'react';
import { FPS_MAX, FPS_MIN, SPREADS, aimShot, type ShotSim, type SimHits } from '../physics/shotSim';
import { SIM_HIT } from '../lib/laneLook';
import { feetInches } from './ShotPanel';
import Slide from './Slide';

/**
 * The shot simulator's card (Goldy's pick S-H, Dec 22), beside the Options tiles in 2D and 3D: how many balls hit the
 * target, then the barrel height, target height, speed, and spread. Where the shot starts and ends is dragged on the
 * field (SimHandles). `about`: 2D's count is close, not exact, because bunkers are straight-sided there.
 */
export default function ShotSimCard({ sim, paint, hits, about, onClose, onChange }: { sim: ShotSim; paint: number; hits: SimHits | null; about?: boolean; onClose: () => void; onChange: (s: ShotSim) => void }) {
  const a = aimShot(sim, paint);
  const inches = (h: number) => Math.round(h * 12);
  return (
    <div className="sim-card" role="group" aria-label="Shot sim">
      <div className="sim-top">
        {a.reaches && <i className="sim-dot" style={{ background: SIM_HIT }} />}
        <span role="status">{!a.reaches ? 'Out of reach' : hits ? `${about ? '~' : ''}${hits.hit} of ${hits.of} hit` : ''}</span>
        <button onClick={onClose} aria-label="Close Shot sim"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" /></svg></button>
      </div>
      <Slide name="Barrel" says="Barrel height" value={feetInches(sim.height)} v={inches(sim.height)} min={6} max={84} step={1} onSet={(v) => onChange({ ...sim, height: v / 12 })} />
      <Slide name="Target" says="Target height" value={feetInches(sim.th)} v={inches(sim.th)} min={3} max={96} step={1} onSet={(v) => onChange({ ...sim, th: v / 12 })} />
      <Slide name="Speed" says="Speed" value={`${a.fps} fps`} v={a.fps} min={FPS_MIN} max={FPS_MAX} step={5} onSet={(v) => onChange({ ...sim, fps: { paint, v } })} />
      <span className="sim-spread" role="group" aria-label="Shot spread">
        {SPREADS.map((p, i) => (
          <button key={p.name} aria-pressed={sim.spread === i} onClick={() => onChange({ ...sim, spread: i })}>{p.name === 'Medium' ? 'Med' : p.name}</button>
        ))}
      </span>
    </div>
  );
}

/** Under the tiles and the card: the shot stays on the field after ✕, so taking it off is its own button. */
export function SimButtons({ onStartHere, onRemove }: { onStartHere?: () => void; onRemove: () => void }) {
  const row = useRef<HTMLDivElement>(null);
  // On a sideways iPad or phone the menu is taller than the screen: bring these into view, then the card, which matters more.
  useEffect(() => {
    row.current?.scrollIntoView({ block: 'nearest' });
    row.current?.previousElementSibling?.scrollIntoView({ block: 'nearest' });
  }, []);
  return (
    <div className="sim-btns" ref={row}>
      {onStartHere && <button onClick={onStartHere}>Shoot from here</button>}
      <button onClick={onRemove}>Remove shot</button>
    </div>
  );
}
