import { Arrow, Group, Line, Wedge } from 'react-konva';
import { FIELD_LENGTH, FIELD_WIDTH } from '../lib/types';
import type { Mark, Pt } from './runs';
import { DIVE, lengthOf, part, spot } from './runs';

// How runs, and shooting on them, look in one place. A whole shot is ShotLine in components/ShotLine.tsx, as in Plan.

export const RUN = '#1d4ed8';
export const SHOT = '#111827';
export const PAINT = '#fde047';
/** Around the picked player and their run, as in Scout (yellow means watched there). */
export const PICKED = '#06b6d4';
/** The highlighted player while a step that was already set is open. */
export const EDITING = '#f97316';
const DASH = [1.6, 1];

/** A route they run. */
export function RunLine({ path, picked, dash, color = RUN }: { path: Pt[]; picked?: boolean; dash?: boolean; color?: string }) {
  const points = path.flat();
  return (
    <>
      {picked && <Line points={points} stroke={PICKED} strokeWidth={2} lineCap="round" lineJoin="round" opacity={0.5} />}
      <Line points={points} stroke={color} strokeWidth={0.8} lineCap="round" lineJoin="round" dash={dash ? DASH : undefined} />
    </>
  );
}

/** Feet of a run drawn as a slide. */
const SLIDE = 12;
/** A run with a slide, dive, or crawl in it (Goldy's pick, Jan 1): arrows for a dive, dots for a crawl, and two lines for a slide. They read without the color. */
export function MarkedRun({ path, marks, picked }: { path: Pt[]; marks: Mark[]; picked?: boolean }) {
  const long = lengthOf(path) || 1;
  const turns = marks.filter((m) => m.k !== 'slide');
  const slide = marks.some((m) => m.k === 'slide') ? Math.max(turns.at(-1)?.at ?? 0, 1 - SLIDE / long) : 1;
  const line = (a: number, b: number) => b > a && <Line key={a} points={part(path, a, b).flat()} stroke={RUN} strokeWidth={0.8} lineCap="round" lineJoin="round" />;
  /** The line, moved over to one side. */
  const rail = (side: number) => {
    const P = part(path, slide, 1);
    return P.flatMap(([x, y], i) => {
      const [p, q] = [P[Math.max(0, i - 1)], P[Math.min(P.length - 1, i + 1)]];
      const d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      return [x - ((q[1] - p[1]) / d) * side, y + ((q[0] - p[0]) / d) * side];
    });
  };
  return (
    <>
      {picked && <Line points={path.flat()} stroke={PICKED} strokeWidth={2} lineCap="round" lineJoin="round" opacity={0.5} />}
      {line(0, turns[0]?.at ?? slide)}
      {turns.map(({ k, at }, i) => {
        const end = turns[i + 1]?.at ?? slide;
        if (k === 'run') return line(at, end);
        const flat = k === 'dive' ? Math.min(end, at + DIVE / long) : at;
        return (
          <Group key={at}>
            {k === 'dive' && [0.15, 0.45, 0.75].map((f) => {
              const [p, q] = [spot(path, at + (flat - at) * f), spot(path, at + (flat - at) * (f + 0.2))];
              return <Line key={f} x={p[0]} y={p[1]} rotation={(Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI} points={[-1.3, -1.9, 0.5, 0, -1.3, 1.9]} stroke={RUN} strokeWidth={0.95} lineCap="round" lineJoin="round" />;
            })}
            {end > flat && <Line points={part(path, flat, end).flat()} stroke={RUN} strokeWidth={1.15} lineCap="round" dash={[0.01, 1.9]} />}
          </Group>
        );
      })}
      {slide < 1 && [1, -1].map((k) => <Line key={k} points={rail(k * 0.95)} stroke={RUN} strokeWidth={0.7} lineCap="round" lineJoin="round" />)}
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

/** Scout: which way they shot, as a short arrow beside them. Where it went isn't known, so it never reaches across the field. */
export function WayMark({ from, to, still }: { from: Pt; to: Pt; still?: boolean }) {
  // Someone standing has their own circle in the way of its start.
  const k = still ? 0.48 : 0.12;
  const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const points = [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k, ...to];
  const head = { pointerLength: long * 0.24, pointerWidth: long * 0.24, lineCap: 'round' as const };
  return (
    <>
      <Arrow points={points} stroke={SHOT} fill={SHOT} strokeWidth={long * 0.17} {...head} />
      <Arrow points={points} stroke={PAINT} fill={PAINT} strokeWidth={long * 0.08} {...head} />
    </>
  );
}

/** Play's bots: which way they usually face from there, as a wide fan, strongest in its middle. Short for whoever isn't picked, or five of them would hide the field. */
export function Fan({ from, to, wide, picked, sel }: { from: Pt; to: Pt; wide: number; picked?: boolean; sel?: boolean }) {
  const far = Math.max(14, Math.hypot(to[0] - from[0], to[1] - from[1]));
  const long = picked ? far : Math.min(far, 24);
  const mid = (Math.atan2(to[1] - from[1], to[0] - from[0]) * 180) / Math.PI;
  const shape = (k: number) => ({ x: from[0], y: from[1], radius: long, angle: wide * k, rotation: mid - (wide * k) / 2, listening: false });
  return (
    <Group clipX={0} clipY={0} clipWidth={FIELD_LENGTH} clipHeight={FIELD_WIDTH}>
      {[1, 0.62, 0.28].map((k) => (
        <Wedge key={k} {...shape(k)} fill={PAINT} opacity={sel ? 0.42 : 0.3} />
      ))}
      <Wedge {...shape(1)} stroke={SHOT} strokeWidth={sel ? 0.9 : 0.45} lineJoin="round" />
    </Group>
  );
}

/** An aim that may be just looking: thin and dashed, with no paint. */
export function LookLine({ from, to }: { from: Pt; to: Pt }) {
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
