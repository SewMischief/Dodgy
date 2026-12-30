// How everyone runs: real people's steps, mixed by speed and by which way they're going (Goldy, Dec 30: "mvi good", and
// "we gotta be able to run sideways while looking/shooting downfield").
// The steps are in steps.json: walks, side steps, and back steps from the 100STYLE dataset by Ian Mason (CC BY 4.0), and a jog
// and a run from Carnegie Mellon's motion capture library (mocap.cs.cmu.edu, made with NSF EIA-0196217). The sprint is that run, sped up.
// Every loop starts with the right foot flat under the body, and the left one is there halfway through, so any two of them can be mixed.
// A foot on the ground moves back exactly as fast as the body moves ahead, so it holds still.
import steps from './steps.json' with { type: 'json' };

export type V3 = [number, number, number];
type Loop = { k: string; v: number; s: number; l: number; r: number; at: Float32Array; n: number };
const PICS = 32, ALL = 17, NO_ARMS = 13;
// Places (hips and feet) turn with the way you're going. The rest are directions, and turn with your hips.
const HIP = 0, NECK = 1, FOOT = [5, 9], ARMS = 13;
const loops: Loop[] = steps.map(q => {
  const n = q.k === 'F' ? ALL : NO_ARMS, at = new Float32Array(PICS * n * 3);
  for (let c = 0, i = 0; c < n * 3; c++) for (let p = 0, v = 0; p < PICS; p++) at[p * n * 3 + c] = (v += q.d[i++]!) / 100;
  return { k: q.k, v: q.v, s: q.s, l: q.l, r: q.r, at, n };
});
const of = (k: string) => loops.filter(l => l.k === k), AHEAD = of('F'), BACK = of('B'), SIDE = of('S');

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)), ease = (v: number) => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); };
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** What the pose needs, in feet, from where you stand: x is where you're facing, y is up, and z is your right. */
export type Steps = { hip: V3; neck: V3; up: V3; ahead: V3; chest: V3; foot: [V3, V3]; toe: [V3, V3]; sole: [V3, V3]; knee: [V3, V3]; elbow: [V3, V3]; hand: [V3, V3] };
/** Where someone is in their stride. One for each player drawn. */
export type Stride = { at: number; way: [number, number] | null; back: number; last: number; pump: number; on: number; was: Float32Array; off: Float32Array };
export const stride = (): Stride => ({ at: 0, way: null, back: 0, last: 0, pump: 0, on: 0, was: new Float32Array(ALL * 3), off: new Float32Array(ALL * 3) });

const sum = new Float32Array(ALL * 3), one = new Float32Array(ALL * 3);
function read(l: Loop, at: number, w: number, k: number) {
  const u = (at - Math.floor(at)) * PICS, i = Math.floor(u) % PICS, f = u - Math.floor(u), W = l.n * 3, a = i * W, b = (i + 1) % PICS * W;
  // slower than the slowest recording: the same steps, shorter
  for (let c = 0; c < W; c++) one[c]! += w * (l.at[a + c]! * (1 - f) + l.at[b + c]! * f) * (k < 1 && (c === FOOT[0]! * 3 || c === FOOT[1]! * 3) ? k : 1);
}
/** Mixes the two nearest speeds of one kind into `one`, and gives back how far a full stride goes. */
function mix(set: Loop[], v: number, at: number): number {
  one.fill(0);
  let i = 0; while (i < set.length - 2 && v > set[i + 1]!.v) i++;
  const a = set[i]!, b = set[i + 1]!, t = clamp((v - a.v) / (b.v - a.v), 0, 1), k = v < a.v ? Math.max(.35, Math.sqrt(v / a.v)) : 1;
  read(a, at, 1 - t, k); if (t) read(b, at, t, 1);
  return (a.s + (b.s - a.s) * t) * k;
}
/** Adds `one` to the total, turned: places by `go`, and directions by `hips`. With `flip`, right and left trade places. */
function add(w: number, go: number, hips: number, flip = false) {
  for (let j = 0; j < ALL; j++) {
    const place = j === HIP || j === FOOT[0] || j === FOOT[1], toes = j > 5 && j < 9 || j > 9 && j < 13, r = place ? go : toes ? hips + .6 * wrap(go - hips) * (Math.abs(wrap(go - hips)) < 1.2 ? 1 : 0) : hips;
    const from = (flip && j > 4 ? j < 9 ? j + 4 : j < 13 ? j - 4 : j < 15 ? j + 2 : j - 2 : j) * 3, x = one[from]!, z = one[from + 2]! * (flip ? -1 : 1), c = Math.cos(r), s = Math.sin(r);
    sum[j * 3]! += w * (x * c - z * s); sum[j * 3 + 1]! += w * one[from + 1]!; sum[j * 3 + 2]! += w * (x * s + z * c);
  }
}
const HALF = Math.PI / 2, HIPS_TURN = 1.3;
/**
 * Takes the next bit of stride. `speed` is in feet a second, `way` is the direction you're going measured from where you're facing
 * (plus is to your right), and `gone` is how far you've come since the last picture.
 * Your hips and legs run where you're going, up to 60 degrees or so away from where you look, and your chest, head, and marker stay downfield.
 */
export function take(s: Stride, speed: number, way: number, gone: number, dt: number): Steps {
  const d: [number, number] = s.way ?? [1, 0], first = !s.way, flip = !first && Math.abs(wrap(way - Math.atan2(d[1], d[0]))) > 1.9, k = first || flip ? 1 : 1 - Math.exp(-dt * 14); d[0] += (Math.cos(way) - d[0]) * k; d[1] += (Math.sin(way) - d[1]) * k; s.way = d;
  const go = Math.hypot(d[0], d[1]) > .2 ? Math.atan2(d[1], d[0]) : way, off = Math.abs(go), right = go > 0;
  // running back starts well past sideways, and it takes a little less than that to go back to running ahead, so nobody flickers between the two
  const want = off > (s.back > .5 ? 1.75 : 2.0) ? 1 : 0; s.back = first || flip ? want : clamp(s.back + (want ? 1 : -1) * dt * 7, 0, 1);
  const back = ease(s.back), side = (1 - ease((speed - 6) / 4)) * ease(1 - Math.abs(off - HALF) / .75), ahead = 1 - back;
  let far = 0; sum.fill(0);
  const part = (w: number, set: Loop[], g: number, hips: number, other = false) => { if (w > .001) { far += w * mix(set, speed, s.at + (other ? .5 : 0)); add(w, g, hips, other); } };
  part(side, SIDE, go, clamp(right ? go - HALF : go + HALF, -.5, .5), right);
  part((1 - side) * ahead, AHEAD, go, HIPS_TURN * Math.tanh(go / HIPS_TURN));
  const b = wrap(go - Math.PI); part((1 - side) * back, BACK, go, HIPS_TURN * Math.tanh(b / HIPS_TURN));
  // Turned right around: the new steps start from where everything was, and that fades out.
  const fade = Math.exp(-dt * 12);
  for (let i = 0; i < sum.length; i++) { s.off[i] = first ? 0 : flip ? s.was[i]! - sum[i]! : s.off[i]! * fade; sum[i]! += s.off[i]!; s.was[i] = sum[i]!; }
  s.at += Math.min(gone, 3) / far; s.at -= Math.floor(s.at);
  const v = (j: number): V3 => [sum[j * 3]!, sum[j * 3 + 1]!, sum[j * 3 + 2]!], n = v(NECK);
  n[2] *= .45; const l = 2 / Math.hypot(...n), hip = v(HIP); // you lean ahead, and only a little to the side, so your body stays over the spot where paint hits you
  return { hip, neck: [hip[0] + n[0] * l, hip[1] + n[1] * l, hip[2] + n[2] * l], up: v(2), ahead: v(3), chest: v(4), foot: [v(5), v(9)], toe: [v(6), v(10)], sole: [v(7), v(11)], knee: [v(8), v(12)], elbow: [v(ARMS), v(ARMS + 2)], hand: [v(ARMS + 1), v(ARMS + 3)] };
}
/** Starts a stride with that foot just planted ahead of you. */
export function plant(s: Stride, right: boolean, speed: number) { const l = AHEAD.reduce((a, b) => Math.abs(b.v - speed) < Math.abs(a.v - speed) ? b : a); s.at = (right ? l.r : l.l) + .02; }
