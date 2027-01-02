// Updates from the other phone come unevenly, so a friend is shown a short wait ago: between two updates that are already here, never as they land.
// The wait follows the connection, and stays as short as it can. Tried on recorded connections (Jan 2, 2027): no freezes on wifi, or on good or busy phone data.
// Pure, so it can be tested without the game. Every time here is in ticks, 60 a second, on the room's clock.
import { LAP, type Move } from './wire.ts';

/** Ticks in a millisecond. */
export const MS = 0.06;
const LAST = 90; // how many updates the wait goes by: the last 3 seconds
const LEAST = 60 * MS, MOST = 260 * MS, SPARE = 5 * MS;
const GROW = 0.15, SHRINK = 0.05; // how fast the wait may change, as a share of the time that passes
const ON = 130 * MS; // how long they carry on the way they were going when the next update is late
const FROZEN = 50 * MS; // holding still this much longer is a freeze you'd see
const EASE = 90 * MS, JUMP = 6; // a correction eases in over this long, and past this many feet they're just there

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const share = (l: number[], p: number) => [...l].sort((a, b) => a - b)[Math.min(l.length - 1, Math.floor(p * l.length))] ?? 0;
const turn = (from: number, to: number) => {
  const d = (to - from) % (2 * Math.PI);
  return d > Math.PI ? d - 2 * Math.PI : d < -Math.PI ? d + 2 * Math.PI : d;
};
const BLEND = ['x', 'y', 'pi', 'lx', 'ly', 'vx', 'vy', 'lift', 'sunk', 'tk', 'tw', 'cr', 'rl'] as const;
/** These count down from a start. Between 0 and a start there's no halfway: blending one made people impossible to hit. */
const TIMERS = ['dive', 'slide', 'glide', 'rise', 'sw'] as const;

export class Friend {
  /** How long ago they're shown, in ticks. */
  wait = 120 * MS;
  /** How many times they stood still because nothing came. */
  freezes = 0;
  private kept: Array<{ k: number; m: Move }> = [];
  private late: number[] = [];
  /** How long a wait each new update would have needed, to be here before the one before it ran out. */
  private need: number[] = [];
  private off = [0, 0];
  private offAt = 0;
  private last = NaN;
  private held = false;

  /** An update is here. k is when it's from, and now is when it came. */
  got(k: number, m: Move, now: number) {
    const L = this.kept, newest = L.at(-1);
    if (L.some((q) => q.k === k) || (newest && k < newest.k - 60)) return;
    this.late.push(now - k);
    if (newest && k > newest.k) this.need.push(now - newest.k);
    for (const l of [this.late, this.need]) if (l.length > LAST) l.shift();
    const s = now - this.wait, was = this.at(s);
    L.splice(L.filter((q) => q.k < k).length, 0, { k, m });
    const is = this.at(s)!;
    // Where they're drawn doesn't jump because more is known: the difference eases out.
    if (was) {
      const [x, y] = this.eased(now), off = [x + was.x - is.x, y + was.y - is.y];
      this.off = Math.hypot(...off) > JUMP ? [0, 0] : off;
      this.offAt = now;
    }
    while (L.length > 2 && L[1].k < s - 30) L.shift();
  }

  /** The friend to draw at this moment, and when that is, or null before their first update. */
  show(now: number): { k: number; move: Move } | null {
    const newest = this.kept.at(-1);
    if (!newest) return null;
    const dt = now - this.last;
    if (dt > 0) {
      const want = clamp(share(this.need, 0.95) + SPARE, LEAST, MOST);
      this.wait += clamp(want - this.wait, -SHRINK * dt, GROW * dt);
    }
    if (!(dt <= 0)) this.last = now;
    const k = now - this.wait, over = k - newest.k - ON;
    if (over >= FROZEN && !this.held) this.freezes++;
    this.held = over >= FROZEN;
    const m = this.at(k)!, [x, y] = this.eased(now);
    return { k, move: x || y ? { ...m, x: m.x + x, y: m.y + y } : m };
  }

  /** How late the last updates came, in ms: the middle one, 9 in 10, 99 in 100, and the latest. */
  spread() {
    return [0.5, 0.9, 0.99, 1].map((p) => Math.round(share(this.late, p) / MS));
  }

  /** They left, or a new visit began: nothing from before counts. */
  forget() {
    this.kept = [];
    this.off = [0, 0];
    this.held = false;
  }

  private eased(now: number) {
    const e = Math.exp(-(now - this.offAt) / EASE);
    return e < 0.001 ? [0, 0] : this.off.map((o) => o * e);
  }

  /** Where the updates put them at this moment, with nothing eased. */
  at(s: number): Move | null {
    const L = this.kept, j = L.findIndex((q) => q.k > s);
    if (!L.length) return null;
    if (j === 0) return L[0].m;
    if (j < 0) {
      const { k, m } = L.at(-1)!, g = Math.min(s - k, ON) / 60, f = g * (1 - 2.2 * g);
      return { ...m, x: m.x + m.vx * f, y: m.y + m.vy * f, step: m.step + Math.hypot(m.vx, m.vy) * f };
    }
    const { k, m: a } = L[j - 1], b = L[j].m, u = (s - k) / (L[j].k - k);
    if (Math.hypot(a.x - b.x, a.y - b.y) > JUMP) return a;
    const m = { ...a };
    for (const f of BLEND) m[f] = a[f] + (b[f] - a[f]) * u;
    for (const f of TIMERS) if (a[f] >= b[f] && b[f] > 0) m[f] = a[f] + (b[f] - a[f]) * u;
    m.a = a.a + turn(a.a, b.a) * u;
    m.step = a.step + ((b.step - a.step + LAP * 1.5) % LAP - LAP / 2) * u;
    return m;
  }
}
