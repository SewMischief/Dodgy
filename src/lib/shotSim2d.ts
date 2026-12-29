import { crosses, meets, type SightBlocker } from './sight.ts';
import { aimShot, crossesTarget, simShots, type Path, type ShotSim, type SimHits } from '../physics/shotSim.ts';
import { STD_PAINT } from '../physics/lanes.ts';

/**
 * A shot's path from above (field x, y pairs), stopped at the first bunker it isn't high enough to clear, or the ground.
 * Bunkers block with their real shapes, in slices (blockShape.ts).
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
      if (b.top) {
        const t = Math.max(h0, h1) < b.from! ? null : meets(b, p[0], p[1], h0, q[0], q[1], h1);
        if (t !== null && t < stop) stop = t;
        continue;
      }
      const t = crosses(b.outline, p[0], p[1], q[0], q[1]);
      if (t !== null && t < stop && h0 + (h1 - h0) * t < b.height) stop = t;
    }
    out.push(p[0] + (q[0] - p[0]) * stop, p[1] + (q[1] - p[1]) * stop);
    if (stop < 1) break;
  }
  return out;
}

/** Balls that hit the target, with bunkers in slices: close to 3D's count, not always the same. */
export function hits2d(at: ShotSim, paint: number, blockers: SightBlocker[]): SimHits {
  const a = aimShot(at, paint), { balls } = simShots(a);
  const r = (a.dir * Math.PI) / 180;
  // Bunkers no ball comes near can't stop one.
  let far = 0, side = 0;
  for (const b of balls) for (const [x, , z] of b) [far, side] = [Math.max(far, x), Math.max(side, Math.abs(z))];
  const close = blockers.filter(({ outline, top }) => {
    const o = top ? [...outline, ...top] : outline;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < o.length; i += 2) {
      const dx = o[i] - at.x, dy = o[i + 1] - at.y, x = dx * Math.cos(r) + dy * Math.sin(r), z = dy * Math.cos(r) - dx * Math.sin(r);
      [x0, x1, z0, z1] = [Math.min(x0, x), Math.max(x1, x), Math.min(z0, z), Math.max(z1, z)];
    }
    return x1 >= 0 && x0 <= far && z1 >= -side && z0 <= side;
  });
  const hit = balls.filter((b) => {
    const p = pathFrom(b, at, a.dir, close);
    const out = (p[p.length - 2] - at.x) * Math.cos(r) + (p[p.length - 1] - at.y) * Math.sin(r);
    return crossesTarget(b, out, a.dist, at.th);
  }).length;
  return { hit, of: balls.length };
}

/** A new shot in 2D: from near the left start box, 75 ft downfield, on the closest line to the middle with no bunker in it. */
export function firstShot(height: number, blockers: SightBlocker[]): ShotSim {
  const at = (y: number): ShotSim => ({ x: 10, y, height, tx: 85, ty: y, th: 3, spread: 1 });
  for (let k = 0; k <= 27; k++)
    for (const y of [60 - k * 2, 60 + k * 2]) {
      const s = at(y), a = aimShot(s, STD_PAINT);
      const p = pathFrom(simShots(a).center, s, a.dir, blockers);
      if (p[p.length - 2] >= s.tx) return s;
    }
  return at(60);
}
