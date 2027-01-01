// What the game's players learned (Goldy, Dec 29): "ai should follow those breakouts", and (Dec 30) "the shooting lanes should
// match our breakouts". The app hands over the layout's breakouts, and this turns each one into what a player does, step by
// step, and which way they usually face from each spot. They're drawn for your side, and both teams use them, each from its own end.
import { moveOf, onTheirOwn, lastBeat, stepAt, standFor, type Played } from '../track/breakoutPlay.ts';
import { FAN, marksIn, part, type Mark, type Pt, type Shot } from '../track/runs.ts';

/** Which way they shoot: the middle of a fan, and how wide it is, in degrees. 0 is a lane, right at the spot. */
export interface Aim { to: Pt; fan: number }
/** Something they do after the break, from a spot: run to another one, or look and shoot that way. No `from` is the start box. */
export interface Line extends Partial<Aim> { k: 'run' | 'shoot'; from?: Pt; to: Pt }
/** One thing to do. Whoever waits for the others starts a moment only when nobody has any of the one before left. */
export type Do = { beat: number } & ({ k: 'run'; path: Pt[]; shots: Array<Aim & { a: number; b: number }>; /** Where they slide, dive, crawl, and run again, along this part of the run. Unset = they run it all. */ marks?: Mark[] } | ({ k: 'shoot'; t: number } & Aim));
export interface Lesson { id: string; name: string; /** One of those that take turns. The others run only when they're picked. */ on: boolean; waits: boolean; slots: Do[][] }
/** All of it for one layout. */
export interface Taught { lessons: Lesson[]; lines: Line[] }

/** Players stop a foot inside the tape, so a run drawn onto it ends there too. Past that, they'd run at it forever. */
const inside = ([x, y]: Pt): Pt => [Math.min(149, Math.max(1, x)), Math.min(119, Math.max(1, y))];
const aim = (s: Shot, fan = 0): Aim => ({ to: [s.tx, s.ty], fan: s.fan ?? fan });

export function teach(breakouts: Array<{ b: Played; name: string; on: boolean }>): Taught {
  const out: Taught = { lessons: [], lines: [] };
  for (const { b, name, on } of breakouts) {
    if (!b.slots.some((s) => s.steps.length)) continue;
    const lines: Line[] = [];
    const slots = b.slots.map((_, slot) => {
      const todo: Do[] = [];
      let at: Pt | undefined;
      for (let beat = 1; beat <= lastBeat(b, slot); beat++) {
        if (!stepAt(b, slot, beat)) continue;
        const { path, shots, marks } = moveOf(b, slot, beat);
        const stills = shots.filter((s) => s.still).sort((p, q) => p.a - q.a);
        let from = 0;
        const run = (to: number) => {
          if (!path.length || to - from < 0.005) return;
          const [a, k] = [from, to - from];
          const moving = shots.filter((s) => !s.still && s.b >= a && s.a <= to).map((s) => ({ ...aim(s), a: Math.max(0, (s.a - a) / k), b: Math.min(1, (s.b - a) / k) }));
          todo.push({ k: 'run', beat, path: part(path, from, to).slice(1).map(inside), shots: moving, ...marksIn(marks, from, to) });
          from = to;
        };
        for (const s of stills) {
          run(s.a);
          todo.push({ k: 'shoot', beat, t: standFor(s), ...aim(s) });
        }
        run(1);
        const last = path.at(-1);
        if (last) {
          const end = inside(last);
          if (at) lines.push({ k: 'run', from: at, to: end });
          at = end;
        }
        // Where they end up is where they shoot from after the break too, but looser: that way, not right at that spot.
        if (at) for (const s of shots) if (!path.length || s.b > 0.95) lines.push({ k: 'shoot', from: at, ...aim(s, FAN.usual) });
      }
      return todo;
    });
    out.lessons.push({ id: b.id, name, on, waits: !onTheirOwn(b), slots });
    if (on) out.lines.push(...lines);
  }
  return out;
}

const flip = ([x, y]: Pt): Pt => [150 - x, y];
/** The same, as the other team does it, from the other end. */
export const otherEnd = ({ lessons, lines }: Taught): Taught => ({
  lessons: lessons.map((l) => ({ ...l, slots: l.slots.map((s) => s.map((d) => (d.k === 'run' ? { ...d, path: d.path.map(flip), shots: d.shots.map((q) => ({ ...q, to: flip(q.to) })) } : { ...d, to: flip(d.to) }))) })),
  lines: lines.map((l) => ({ ...l, ...(l.from && { from: flip(l.from) }), to: flip(l.to) })),
});

/** One of them, or null for a player's own idea, which counts as much as `own` of them. */
export function choose<T>(list: T[], own = 1, rnd = Math.random): T | null {
  // With nothing drawn, not even a roll: the game plays out exactly as it did without any of this.
  return list.length ? list[Math.floor(rnd() * (list.length + own))] ?? null : null;
}

/** Takes turns at random (Goldy, Dec 30: "randomly cycle through them"): nothing comes up twice until everything had a turn. */
export function takeTurns(rnd = Math.random) {
  let left: string[] = [];
  let last: string | undefined;
  return <T extends { id: string }>(list: T[]): T | null => {
    if (!list.length) return null;
    let now = list.filter((l) => left.includes(l.id));
    // A new round never starts with the one that ended the last.
    if (!now.length) {
      left = list.map((l) => l.id);
      now = list.length > 1 ? list.filter((l) => l.id !== last) : list;
    }
    const l = now[Math.floor(rnd() * now.length)];
    left = left.filter((id) => id !== l.id);
    last = l.id;
    return l;
  };
}

/** Somewhere in a fan, more often near its middle: the spot to shoot at, from where they stand. */
export function within(from: Pt, { to, fan }: Aim, rnd = Math.random): Pt {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const turn = ((rnd() + rnd() - 1) * fan * Math.PI) / 360;
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  return [from[0] + dx * c - dy * s, from[1] + dx * s + dy * c];
}

/**
 * Who does what: one part for each of `players`, in order across the box. `you` is the part you took, so nobody else gets
 * it. With fewer players than parts, which ones sit out is by chance, but never one with a run or shot before an empty one.
 */
export function parts(l: Lesson, players: number, you = -1, rnd = Math.random): Do[][] {
  const free = l.slots.map((s, i) => ({ s, i, r: rnd() })).filter((q) => q.i !== you);
  const kept = free.sort((a, b) => +!a.s.length - +!b.s.length || a.r - b.r).slice(0, players).sort((a, b) => a.i - b.i).map((q) => q.s);
  while (kept.length < players) kept.push([]);
  return kept;
}
