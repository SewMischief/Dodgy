import { useEffect, useRef, type CSSProperties } from 'react';
import { FPS_MAX, FPS_MIN, SPREADS, aimShot, type ShotSim, type SimHits } from '../physics/shotSim';
import { SIM_HIT } from '../lib/laneLook';
import { feetInches } from './ShotPanel';

/**
 * The shot simulator's card (Goldy's pick S-H, Dec 22), beside the Options tiles in 2D and 3D: how many balls hit the
 * target, then the barrel height, target height, speed, and spread. Where the shot starts and ends is dragged on the
 * field (SimHandles). `about`: 2D's count is close, not exact, because bunkers are straight-sided there.
 */
export default function ShotSimCard({ sim, paint, hits, about, onClose, onChange }: { sim: ShotSim; paint: number; hits: SimHits | null; about?: boolean; onClose: () => void; onChange: (s: ShotSim) => void }) {
  const a = aimShot(sim, paint);
  const slide = (name: string, says: string, value: string, v: number, min: number, max: number, step: number, set: (v: number) => void) => (
    <label className="sim-slide">
      <span>{name}</span>
      <b>{value}</b>
      <input type="range" aria-label={says} aria-valuetext={value} min={min} max={max} step={step} value={v} style={{ '--at': Math.max(0, Math.min(1, (v - min) / (max - min))) } as CSSProperties} onChange={(e) => set(Number(e.target.value))} />
    </label>
  );
  const inches = (h: number) => Math.round(h * 12);
  return (
    <div className="sim-card" role="group" aria-label="Shot sim">
      <div className="sim-top">
        {a.reaches && <i className="sim-dot" style={{ background: SIM_HIT }} />}
        <span role="status">{!a.reaches ? 'Out of reach' : hits ? `${about ? '~' : ''}${hits.hit} of ${hits.of} hit` : ''}</span>
        <button onClick={onClose} aria-label="Close Shot sim"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" /></svg></button>
      </div>
      {slide('Barrel', 'Barrel height', feetInches(sim.height), inches(sim.height), 6, 84, 1, (v) => onChange({ ...sim, height: v / 12 }))}
      {slide('Target', 'Target height', feetInches(sim.th), inches(sim.th), 3, 96, 1, (v) => onChange({ ...sim, th: v / 12 }))}
      {slide('Speed', 'Speed', `${a.fps} fps`, a.fps, FPS_MIN, FPS_MAX, 5, (v) => onChange({ ...sim, fps: { paint, v } }))}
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
