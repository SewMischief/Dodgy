import { Arrow, Line } from 'react-konva';
import type { Pt } from './runs';
import { part, spot } from './runs';

// How runs and shots look, all in one place, so a new look for paint only has to be made here.

export const RUN = '#1d4ed8';
export const SHOT = '#111827';
export const PAINT = '#fde047';
/** Around the picked player and their run, as in Scout (yellow means watched there). */
export const PICKED = '#06b6d4';
const DASH = [1.6, 1];

/** A route they run. */
export function RunLine({ path, picked, dash }: { path: Pt[]; picked?: boolean; dash?: boolean }) {
  const points = path.flat();
  return (
    <>
      {picked && <Line points={points} stroke={PICKED} strokeWidth={2} lineCap="round" lineJoin="round" opacity={0.5} />}
      <Line points={points} stroke={RUN} strokeWidth={0.8} lineCap="round" lineJoin="round" dash={dash ? DASH : undefined} />
    </>
  );
}

/** Where on the route they shoot: a long yellow stretch, or one point. */
export function ShootingFrom({ path, a, b }: { path: Pt[]; a: number; b: number }) {
  const one = a === b;
  const at = one ? spot(path, a) : null;
  const points = (at ? [at, at] : part(path, a, b)).flat();
  return (
    <>
      <Line points={points} stroke={SHOT} strokeWidth={one ? 3 : 2.4} lineCap="round" lineJoin="round" />
      <Line points={points} stroke={PAINT} strokeWidth={one ? 1.9 : 1.5} lineCap="round" lineJoin="round" />
    </>
  );
}

/** A shot, or an aim that may be just looking, from where they were to what it's at. */
export function ShotLine({ from, to }: { from: Pt; to: Pt }) {
  return <Arrow points={[...from, ...to]} stroke={SHOT} fill={SHOT} strokeWidth={0.45} pointerLength={2} pointerWidth={2} dash={DASH} />;
}

/** One ball on its way: [tail x, y, front x, y]. */
export function Ball({ points }: { points: number[] }) {
  return (
    <>
      <Line points={points} stroke={SHOT} strokeWidth={1.7} lineCap="round" />
      <Line points={points} stroke={PAINT} strokeWidth={0.9} lineCap="round" />
    </>
  );
}
