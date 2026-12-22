import { SPREADS, widthAt, barrelShots, type Barrel } from '../physics/barrel';
import type { BarrelHits, BarrelSpot } from '../lib/barrel3d';

export type PlacedBarrel = Barrel & BarrelSpot;

const feetInches = (h: number) => {
  const t = Math.round(h * 12);
  return `${Math.floor(t / 12)}'${t % 12}"`;
};

/**
 * The barrel simulator's controls (Goldy's list, Dec 17): they grow out of the Shot Dynamics tile, under its paint.
 * Stand where you'd shoot, look that way, and put the barrel there; then walk around and see where the paint goes.
 */
export default function BarrelPanel({ barrel, hits, onPut, onChange, onRemove }: { barrel: PlacedBarrel | null; hits: BarrelHits | null; onPut: () => void; onChange: (p: Partial<PlacedBarrel>) => void; onRemove: () => void }) {
  if (!barrel) return <button className="pc-go opp-add" onClick={onPut}>+ Barrel here</button>;
  const s = barrelShots(barrel);
  const step = (name: string, value: string, less: [string, () => void], more: [string, () => void]) => (
    <div className="opp-line barrel-line">
      <span>{name}</span>
      <button className="pc-ib" onClick={less[1]} aria-label={less[0]}>−</button>
      <b className="shot-val">{value}</b>
      <button className="pc-ib" onClick={more[1]} aria-label={more[0]}>+</button>
    </div>
  );
  const height = (d: number) => onChange({ height: Math.round(Math.max(0.5, Math.min(7, barrel.height + d)) * 12) / 12 });
  const tilt = (d: number) => onChange({ tilt: Math.max(-15, Math.min(30, barrel.tilt + d)) });
  return (
    <>
      {step('Barrel', feetInches(barrel.height), ['Barrel lower', () => height(-0.25)], ['Barrel higher', () => height(0.25)])}
      {step('Tilt', `${barrel.tilt.toFixed(1)}°`, ['Tilt down', () => tilt(-0.5)], ['Tilt up', () => tilt(0.5)])}
      {step('Turn', `${Math.round(((barrel.dir % 360) + 360) % 360)}°`, ['Turn left', () => onChange({ dir: barrel.dir - 1 })], ['Turn right', () => onChange({ dir: barrel.dir + 1 })])}
      <span className="pc-seg pc-wide" aria-label="Shot spread">
        {SPREADS.map((p, i) => (
          <button key={p.name} className={'pc-s' + (barrel.spread === i ? ' on' : '')} onClick={() => onChange({ spread: i })}>{p.name}</button>
        ))}
      </span>
      <div className="opp-note">
        {widthAt(s, 50) > 0 && `${widthAt(s, 50).toFixed(1)} ft wide at 50 ft. `}
        {widthAt(s, 100) > 0 && `${widthAt(s, 100).toFixed(1)} ft at 100 ft. `}
        {hits && `${hits.bunkers} of ${hits.bunkers + hits.ground} balls hit a bunker.`}
      </div>
      <div className="opp-line">
        <button className="opp-small" onClick={onPut}>Move here</button>
        <button className="pc-ib" onClick={onRemove} aria-label="Remove barrel">✕</button>
      </div>
    </>
  );
}
