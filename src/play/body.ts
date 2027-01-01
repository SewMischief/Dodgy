// What paint can hit on a player: everything you see drawn, from the shoes to the marker, hopper, and pods, in whatever pose they're in.
import * as THREE from 'three';
import { src } from './model';

const BALL = .028; // half of a .68 caliber ball, in feet
/** The smaller copy of a player, fattened by half a ball, so a ball that only brushes them still touches. */
let shape: { n: number; at: Float32Array; joint: Uint8Array; much: Float32Array; tri: ArrayLike<number> } | undefined;
function load() {
  const g = src.far.geometry, p = g.getAttribute('position'), m = g.getAttribute('normal'), j = g.getAttribute('skinIndex'), w = g.getAttribute('skinWeight'), n = p.count;
  const s = { n, at: new Float32Array(n * 3), joint: new Uint8Array(n * 3), much: new Float32Array(n * 3), tri: g.index!.array };
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { s.at[i * 3 + k] = p.getComponent(i, k) + m.getComponent(i, k) * BALL; s.joint[i * 3 + k] = j.getComponent(i, k); s.much[i * 3 + k] = w.getComponent(i, k); }
  return s;
}
/** One player's outside, as last drawn: ahead, up, and to the side of where they stand, and the box around it all. */
export interface Body { v: Float32Array; lo: number[]; hi: number[] }
const M = new THREE.Matrix4();
export function bodyOf(mesh: THREE.SkinnedMesh, was?: Body): Body {
  const s = (shape ??= load()), b = was ?? { v: new Float32Array(s.n * 3), lo: [], hi: [] }, J = mesh.skeleton.bones.map((o, i) => M.multiplyMatrices(o.matrix, mesh.skeleton.boneInverses[i]!).toArray());
  b.lo = [99, 99, 99]; b.hi = [-99, -99, -99];
  for (let i = 0; i < s.n * 3; i += 3) {
    const x = s.at[i]!, y = s.at[i + 1]!, z = s.at[i + 2]!; let X = 0, Y = 0, Z = 0;
    for (let k = i; k < i + 3; k++) { const w = s.much[k]!; if (!w) continue; const e = J[s.joint[k]!]!; X += w * (e[0]! * x + e[4]! * y + e[8]! * z + e[12]!); Y += w * (e[1]! * x + e[5]! * y + e[9]! * z + e[13]!); Z += w * (e[2]! * x + e[6]! * y + e[10]! * z + e[14]!); }
    b.v[i] = X; b.v[i + 1] = Y; b.v[i + 2] = Z;
    if (X < b.lo[0]!) b.lo[0] = X; if (X > b.hi[0]!) b.hi[0] = X; if (Y < b.lo[1]!) b.lo[1] = Y; if (Y > b.hi[1]!) b.hi[1] = Y; if (Z < b.lo[2]!) b.lo[2] = Z; if (Z > b.hi[2]!) b.hi[2] = Z;
  }
  return b;
}
/** Does a ball going straight from `a` to `b` touch them? Both are measured the way the body is. */
export function touches({ v, lo, hi }: Body, a: number[], b: number[]): boolean {
  for (let k = 0; k < 3; k++) if (Math.max(a[k]!, b[k]!) < lo[k]! || Math.min(a[k]!, b[k]!) > hi[k]!) return false;
  const t = shape!.tri, ox = a[0]!, oy = a[1]!, oz = a[2]!, dx = b[0]! - ox, dy = b[1]! - oy, dz = b[2]! - oz;
  for (let i = 0; i < t.length; i += 3) {
    const A = t[i]! * 3, B = t[i + 1]! * 3, C = t[i + 2]! * 3, ax = v[A]!, ay = v[A + 1]!, az = v[A + 2]!, ex = v[B]! - ax, ey = v[B + 1]! - ay, ez = v[B + 2]! - az, gx = v[C]! - ax, gy = v[C + 1]! - ay, gz = v[C + 2]! - az;
    const hx = dy * gz - dz * gy, hy = dz * gx - dx * gz, hz = dx * gy - dy * gx, d = ex * hx + ey * hy + ez * hz; if (Math.abs(d) < 1e-12) continue;
    const tx = ox - ax, ty = oy - ay, tz = oz - az, u = (tx * hx + ty * hy + tz * hz) / d; if (u < 0 || u > 1) continue;
    const kx = ty * ez - tz * ey, ky = tz * ex - tx * ez, kz = tx * ey - ty * ex, w = (dx * kx + dy * ky + dz * kz) / d; if (w < 0 || u + w > 1) continue;
    const at = (gx * kx + gy * ky + gz * kz) / d; if (at >= 0 && at <= 1) return true;
  }
  return false;
}
