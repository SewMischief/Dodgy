import { crosses, type SightBlocker } from './sight.ts';
import type { Path, ShotSim } from '../physics/shotSim.ts';

/**
 * A shot's path from above (field x, y pairs), stopped at the first bunker it isn't high enough to clear, or the ground.
 * Bunkers count as straight-sided here, like 2D Sightlines; 3D uses their real shapes.
 */
export function pathFrom(path: Path, at: ShotSim, dir: number, blockers: SightBlocker[]): number[] {
  const a = (dir * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  const place = ([x, , z]: Path[number]): [number, number] => [at.x + x * c - z * s, at.y + x * s + z * c];
  const out = place(path[0]) as number[];
  for (let i = 1; i < path.length; i++) {
    const p = place(path[i - 1]), q = place(path[i]), h0 = path[i - 1][1], h1 = path[i][1];
    let stop = h1 < 0 && h0 > h1 ? h0 / (h0 - h1) : 1;
    for (const b of blockers) {
      if (Math.min(h0, h1) >= b.height) continue;
      const t = crosses(b.outline, p[0], p[1], q[0], q[1]);
      if (t !== null && t < stop && h0 + (h1 - h0) * t < b.height) stop = t;
    }
    out.push(p[0] + (q[0] - p[0]) * stop, p[1] + (q[1] - p[1]) * stop);
    if (stop < 1) break;
  }
  return out;
}
