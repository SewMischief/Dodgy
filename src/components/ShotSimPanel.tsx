import { FPS_MAX, FPS_MIN, SPREADS, aimShot, simShots, widthAt, type ShotSim } from '../physics/shotSim';
import type { SimHits } from '../lib/shotSim3d';

const feetInches = (h: number) => {
  const t = Math.round(h * 12);
  return `${Math.floor(t / 12)}'${t % 12}"`;
};

/**
 * The shot simulator's controls (Goldy's list, Dec 17), grown out of Shot Dynamics in 2D and 3D. Where the shot starts and
 * what it's aimed at are dragged on the field; here are the barrel height, target height, velocity, and spread.
 */
export default function ShotSimPanel({ sim, paint, hits, addLabel, onAdd, onStartHere, onChange }: { sim: ShotSim | null; paint: number; hits?: SimHits | null; addLabel: string; onAdd: () => void; onStartHere?: () => void; onChange: (s: ShotSim | null) => void }) {
  if (!sim) return <button className="pc-go opp-add" onClick={onAdd}>{addLabel}</button>;
  const a = aimShot(sim, paint);
  const wide = widthAt(simShots(a), a.dist);
  const step = (name: string, value: string, set: (way: -1 | 1) => void) => (
    <div className="opp-line sim-line">
      <span>{name}</span>
      <button className="pc-ib" onClick={() => set(-1)} aria-label={name + ' down'}>−</button>
      <b className="shot-val">{value}</b>
      <button className="pc-ib" onClick={() => set(1)} aria-label={name + ' up'}>+</button>
    </div>
  );
  const feet = (v: number, way: number) => Math.round(Math.max(0.25, Math.min(8, v + way / 4)) * 4) / 4;
  return (
    <>
      <div className="opp-note">Drag the white ring to move the shooter, and the red ring to move the target.</div>
      {step('Barrel height', feetInches(sim.height), (w) => onChange({ ...sim, height: feet(sim.height, w) }))}
      {step('Target height', feetInches(sim.th), (w) => onChange({ ...sim, th: feet(sim.th, w) }))}
      {step('Velocity', `${a.fps} fps`, (w) => onChange({ ...sim, fps: { paint, v: Math.max(FPS_MIN, Math.min(FPS_MAX, a.fps + w * 5)) } }))}
      <span className="pc-seg pc-wide" aria-label="Shot spread">
        {SPREADS.map((p, i) => (
          <button key={p.name} className={'pc-s' + (sim.spread === i ? ' on' : '')} onClick={() => onChange({ ...sim, spread: i })}>{p.name}</button>
        ))}
      </span>
      <div className="opp-note">
        {a.reaches ? `Target ${Math.round(a.dist)} ft away.${wide ? ` Shots spread ${wide.toFixed(1)} ft wide by then.` : ''}` : `Target ${Math.round(a.dist)} ft away: out of reach.`}
        {hits && ` ${hits.bunkers} of ${hits.bunkers + hits.ground} balls hit a bunker.`}
      </div>
      <div className="opp-line">
        {onStartHere && <button className="opp-small" onClick={onStartHere}>Shoot from here</button>}
        <button className="opp-small" onClick={() => onChange(null)}>Remove</button>
      </div>
    </>
  );
}
