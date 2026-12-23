import type { ReactNode } from 'react';
import type { Settings } from '../lib/types';
import { eyeFor } from '../lib/pose';
import { gunFor, lanePaint, shooterHeight } from '../lib/laneLook';
import { PAINTS } from '../physics/lanes';

const feetInches = (h: number) => {
  const t = Math.round(h * 12);
  return `${Math.floor(t / 12)}'${t % 12}"`;
};
const clampHeight = (h: number) => Math.round(Math.max(4.5, Math.min(7, h)) * 12) / 12;
const ball = (i: number) => {
  const p = PAINTS[i];
  return `${p.grams} g · ${p.caliber.toFixed(3).replace(/^0/, '')} · ${p.fps} fps`;
};

/**
 * The Shot card (Goldy, Dec 16): how tall the shooter is, and the paint, from the deck's green line (best) to its
 * red line (worst). Lanes, their cones, break range and wind lines, and the opps' sight shadows and beams all follow
 * it, so you can see exactly where shots go and where they can't. Opens inside the walk's Options card.
 */
export default function ShotPanel({ settings, onSettings, short, children }: { settings: Settings; onSettings: (p: Partial<Settings>) => void; short?: boolean; children?: ReactNode }) {
  const h = shooterHeight(settings);
  const paint = lanePaint(settings);
  const set = (patch: { height?: number; paint?: number }) => onSettings({ shot: { ...settings.shot, ...patch } });
  return (
    <div className="opp-panel shot-panel">
      <div className="opp-line">
        <span className="shot-name">Shooter</span>
        <button className="pc-ib" onClick={() => set({ height: clampHeight(h - 1 / 12) })} aria-label="Shorter">−</button>
        <b className="shot-val">{feetInches(h)}</b>
        <button className="pc-ib" onClick={() => set({ height: clampHeight(h + 1 / 12) })} aria-label="Taller">+</button>
      </div>
      {!short && <div className="opp-note">
        Lanes start at {feetInches(gunFor(h))}. Opps' eyes: {feetInches(eyeFor(h, 'standing'))} standing, {feetInches(eyeFor(h, 'kneeling'))} kneeling.
      </div>}
      <span className="pc-seg pc-wide shot-paints" aria-label="Paint">
        {PAINTS.map((p, i) => (
          <button key={p.name} className={'pc-s' + (paint === i ? ' on' : '')} onClick={() => set({ paint: i })}>
            <i className="shot-dot" style={{ background: p.color }} />
            {i === 2 ? 'Std' : p.name}
          </button>
        ))}
      </span>
      <div className="opp-note">
        {PAINTS[paint].name} paint: {short ? ball(paint).replace(/ · \d+ fps$/, '') : ball(paint)}
      </div>
      {children}
    </div>
  );
}
