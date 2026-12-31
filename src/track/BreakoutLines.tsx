import { routeOf } from './breakoutPlay';
import type { Breakout } from './types';

export const RUNNER = ['#2563eb', '#ea580c', '#16a34a', '#9333ea', '#0891b2'];

/** Each runner's path in a breakout, in field feet, with a dot where they end up. */
export function BreakoutLines({ b }: { b: Breakout }) {
  return (
    <g>
      {b.slots.map((s, i) => {
        const pts = [...s.steps].sort((x, y) => x.beat - y.beat);
        if (!pts.length) return null;
        const end = pts[pts.length - 1];
        return (
          <g key={i}>
            {(pts.length > 1 || routeOf(pts[0])) && <polyline points={pts.map((p) => routeOf(p)?.join(' ') ?? `${p.x},${p.y}`).join(' ')} fill="none" stroke={RUNNER[i % 5]} strokeWidth={1.4} strokeLinejoin="round" />}
            <circle cx={end.x} cy={end.y} r={2.4} fill={RUNNER[i % 5]} stroke="#fff" strokeWidth={0.6} />
          </g>
        );
      })}
    </g>
  );
}
