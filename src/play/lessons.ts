// What the game's players learned (Goldy, Dec 29): "ai should follow those breakouts". The app hands over the breakouts
// picked in Teach the AI, and this turns each one into what a player does, step by step, and which way they usually face
// from each spot. You draw them for your side, and both teams use them, each from its own end.
import { moveOf, onTheirOwn, lastBeat, stepAt, STAND_FOR, type Played } from '../track/breakoutPlay.ts';
import { FAN, part, type Pt, type Shot } from '../track/runs.ts';

export type Often = 0 | 1 | 2;
/** Which way they shoot: the middle of a fan, and how wide it is, in degrees. */
export interface Aim { to: Pt; fan: number }
/** Something they do after the break, from a spot: run to another one, or look and shoot that way. No `from` is the start box. */
export interface Line extends Partial<Aim> { k: 'run' | 'shoot'; from?: Pt; to: Pt; often: Often }
/** One thing to do. Whoever waits for the others starts a moment only when nobody has any of the one before left. */
export type Do = { beat: number } & ({ k: 'run'; path: Pt[]; shots: Array<Aim & { a: number; b: number }> } | ({ k: 'shoot'; t: number } & Aim));
export interface Lesson { often: Often; waits: boolean; slots: Do[][] }
/** All of it for one layout. */
export interface Taught { lessons: Lesson[]; lines: Line[] }

/** Players stop a foot inside the tape, so a run drawn onto it ends there too. Past that, they'd run at it forever. */
const inside = ([x, y]: Pt): Pt => [Math.min(149, Math.max(1, x)), Math.min(119, Math.max(1, y))];
const aim = (s: Shot): Aim => ({ to: [s.tx, s.ty], fan: s.fan ?? FAN.usual });

export function teach(breakouts: Array<Played & { ai?: Often }>): Taught {
  const out: Taught = { lessons: [], lines: [] };
  for (const b of breakouts) {
    if (b.ai === undefined || !b.slots.some((s) => s.steps.length)) continue;
    const often = b.ai;
    const slots = b.slots.map((_, slot) => {
      const todo: Do[] = [];
      let at: Pt | undefined;
      for (let beat = 1; beat <= lastBeat(b, slot); beat++) {
        if (!stepAt(b, slot, beat)) continue;
        const { path, shots } = moveOf(b, slot, beat);
        const stills = shots.filter((s) => s.still).sort((p, q) => p.a - q.a);
        let from = 0;
        const run = (to: number) => {
          if (!path.length || to - from < 0.005) return;
          const [a, k] = [from, to - from];
          const on = shots.filter((s) => !s.still && s.b >= a && s.a <= to).map((s) => ({ ...aim(s), a: Math.max(0, (s.a - a) / k), b: Math.min(1, (s.b - a) / k) }));
          todo.push({ k: 'run', beat, path: part(path, from, to).slice(1).map(inside), shots: on });
          from = to;
        };
        for (const s of stills) {
          run(s.a);
          todo.push({ k: 'shoot', beat, t: STAND_FOR, ...aim(s) });
        }
        run(1);
        const last = path.at(-1);
        if (last) {
          const end = inside(last);
          if (at) out.lines.push({ k: 'run', from: at, to: end, often });
          at = end;
        }
        // Where they end up is where they shoot from after the break too.
        if (at) for (const s of shots) if (!path.length || s.b > 0.95) out.lines.push({ k: 'shoot', from: at, ...aim(s), often });
      }
      return todo;
    });
    out.lessons.push({ often, waits: !onTheirOwn(b), slots });
  }
  return out;
}

const flip = ([x, y]: Pt): Pt => [150 - x, y];
/** The same, as the other team does it, from the other end. */
export const otherEnd = ({ lessons, lines }: Taught): Taught => ({
  lessons: lessons.map((l) => ({ ...l, slots: l.slots.map((s) => s.map((d) => (d.k === 'run' ? { ...d, path: d.path.map(flip), shots: d.shots.map((q) => ({ ...q, to: flip(q.to) })) } : { ...d, to: flip(d.to) }))) })),
  lines: lines.map((l) => ({ ...l, ...(l.from && { from: flip(l.from) }), to: flip(l.to) })),
});

/** How much each one counts against the others, and against a player's own idea. On its own, one happens 25, 50, or 75% of the time. */
const PULL = [1, 3, 9];
export const OWN = 3;
export function choose<T extends { often: Often }>(list: T[], own = OWN, rnd = Math.random): T | null {
  // With nothing drawn, not even a roll: the game plays out exactly as it did without any of this.
  if (!list.length) return null;
  let r = rnd() * list.reduce((n, l) => n + PULL[l.often], own);
  for (const l of list) if ((r -= PULL[l.often]) < 0) return l;
  return null;
}

/** Somewhere in a fan, more often near its middle: the spot to shoot at, from where they stand. */
export function within(from: Pt, { to, fan }: Aim, rnd = Math.random): Pt {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const turn = ((rnd() + rnd() - 1) * fan * Math.PI) / 360;
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  return [from[0] + dx * c - dy * s, from[1] + dx * s + dy * c];
}

/** Who does what: `players` places to fill, in order across the box, with the parts that have something to do. Which ones sit out is by chance. */
export function parts(l: Lesson, players: number, rnd = Math.random): Do[][] {
  const on = l.slots.map((s, i) => ({ s, i, r: rnd() })).filter((q) => q.s.length);
  const kept = on.sort((a, b) => a.r - b.r).slice(0, players).sort((a, b) => a.i - b.i).map((q) => q.s);
  // Everyone with nothing drawn goes in between, so the drawn ones don't all bunch up on one side.
  while (kept.length < players) kept.splice(Math.floor(rnd() * (kept.length + 1)), 0, []);
  return kept;
}
