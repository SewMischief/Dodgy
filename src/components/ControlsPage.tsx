import { useState } from 'react';
import { LOOK_SPEEDS, type LookSpeed, type Settings } from '../lib/types';
import { INVERTS, inverted, setInverted } from '../lib/invert';
import { EYE_HIGH, EYE_LOW, myEye, nudgeEye, POSE_CYCLE, POSE_NAME, type Pose } from '../lib/pose';
import { feetInches } from './ShotPanel';
import { Sheet } from './Sheet';

const SPEED_NAME: Record<LookSpeed, string> = { slow: 'Slow', medium: 'Medium', fast: 'Fast' };

function Step({ name, value, low, high, set }: { name: string; value: number; low: number; high: number; /** One inch down or up. */ set: (d: 1 | -1) => void }) {
  return (
    <div className="dm-row">
      <span>{name}</span>
      <span className="ct-step">
        <button className="btn" aria-label={name + ' lower'} disabled={value <= low} onClick={() => set(-1)}>−</button>
        <b>{feetInches(value)}</b>
        <button className="btn" aria-label={name + ' higher'} disabled={value >= high} onClick={() => set(1)}>+</button>
      </span>
    </div>
  );
}

/**
 * Controls (Goldy, Dec 27), a page of the Dodgy menu: your viewing height in each pose, which controls are inverted (lib/invert),
 * how fast looking turns, and which side the sticks are on. It's all for the 3D view; Play has its own, and shares the inverted looking.
 */
export default function ControlsPage({ settings, onSettings, onClose }: { settings: Settings; onSettings: (p: Partial<Settings>) => void; onClose: () => void }) {
  const { personHeight: h, ownEyes: own } = settings;
  const [, redraw] = useState(0);
  const flip = (k: (typeof INVERTS)[number]['key'], on: boolean) => {
    setInverted(k, on);
    redraw((n) => n + 1);
  };
  const eye = (pose: Pose) => (d: 1 | -1) => onSettings({ ownEyes: nudgeEye(h, pose, own, d) });
  const speed = settings.lookSpeed ?? 'medium';
  const changed = !!own || speed !== 'medium' || !!settings.swapSticks || INVERTS.some((i) => inverted(i.key));
  return (
    <Sheet title="Controls" onClose={onClose}>
      <div className="ct-part">
        <h3>Viewing heights</h3>
        {POSE_CYCLE.map((p) => <Step key={p} name={POSE_NAME[p]} value={myEye(h, p, own)} low={EYE_LOW} high={EYE_HIGH} set={eye(p)} />)}
      </div>
      <div className="ct-part ct-invert">
        <h3>Invert</h3>
        {INVERTS.map(({ key, label }) => (
          <label key={key} className="dm-row">
            <span>{label}</span>
            <input type="checkbox" checked={inverted(key)} onChange={(e) => flip(key, e.target.checked)} />
          </label>
        ))}
      </div>
      <div className="ct-part">
        <h3>Look speed</h3>
        <div className="ct-speeds">
          {(Object.keys(LOOK_SPEEDS) as LookSpeed[]).map((k) => (
            <button key={k} className={'btn seg' + (k === speed ? ' on' : '')} aria-pressed={k === speed} onClick={() => onSettings({ lookSpeed: k })}>{SPEED_NAME[k]}</button>
          ))}
        </div>
        <label className="dm-row">
          <span>Sticks on the right</span>
          <input type="checkbox" checked={!!settings.swapSticks} onChange={(e) => onSettings({ swapSticks: e.target.checked })} />
        </label>
      </div>
      <button className="btn ct-reset" disabled={!changed} onClick={() => (INVERTS.forEach((i) => flip(i.key, false)), onSettings({ ownEyes: undefined, lookSpeed: undefined, swapSticks: undefined }))}>Reset controls</button>
    </Sheet>
  );
}
