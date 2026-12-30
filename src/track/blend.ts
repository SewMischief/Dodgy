// One player in one point, put together from several scouts' copies (combining scouts' logs, step 2).
// One copy leads: its order and its times are the ones kept. The others fill in what it missed, and vote on what differs.
// - Something nobody else logged is never a vote against it. Not logged = not seen.
// - Two scouts agree when they name the same bunker. Where they differ, more than half wins. Else it's left out until
//   someone picks, and the player is marked open: scouts disagree. Spots are never averaged.
// - Anything taken from another copy has no time, since two scouts' taps can't be put in one order.
// Pure, so it's tested on its own.
import type { Own, Who } from './ownSteps.ts';
import type { TrackEvent } from './types';

/** The same bunker this close in time (ms), from two scouts, is one sighting. */
const ONE = 15_000;
/** Two bunkers this close (ms) can't both be where they were: more than half wins. */
const CLASH = 6_000;
/** Up to this far apart (ms) it could also be a quick move, so nobody is outvoted. Further apart, it was a move. */
const MOVED = 10_000;
/** Doing something this long (ms) after someone else has them out is a vote against the out. */
const STILL_IN = 8_000;
/** An out tapped this long (ms) in, before their breakout was Set: calling it a breakout one was only the app's guess. */
const GUESS = 15_000;
/** With no bunker to go by, two spots this close (ft) are the same. */
const NEAR_FT = 6;

export interface Copy {
  id: string;
  p: Own;
  /** Added to this copy's times to put them on one shared clock. Undefined = they can't be set beside the others'. */
  shift?: number;
}
/** Which bunker a spot is at, if any. */
export type Where = (x: number, y: number) => string | undefined;

/** Something the scouts disagree about. */
export interface Split {
  /** The same however often the logs are sent again, so an answer to it lasts. */
  id: string;
  what: 'breakout' | 'spot' | 'out' | 'when';
  /** Each side: who says so, and what. `yes` is for an out: whether it happened, or whether it was on the break. */
  options: Array<{ copies: string[]; at?: [number, number]; path?: number[]; yes?: boolean }>;
  /** The answer, once there is one: a copy on the side that's right, two joined by BOTH in the order they went, or OPEN. */
  pick?: string;
}
/** They were at both places, one after the other. */
export const BOTH = '+';
/** Settled, but nobody knows: it stays out of the game. */
export const OPEN = '?';
export interface Blended {
  events: TrackEvent[];
  steps: Array<number | null>;
  splits: Split[];
  /** What nobody can say until someone picks. */
  open?: { spot?: true; out?: true };
}

/** One step of one copy: where they were, and what they did there. */
interface Seen {
  c: string;
  beat: number;
  /** On the shared clock. */
  t?: number;
  /** On its own copy's clock. */
  own: number | null;
  x: number;
  y: number;
  bunker?: string;
  /** They ran there in this step. Else they were still there, shooting. */
  ran: boolean;
  events: TrackEvent[];
}
/** What the scouts saw at one place, at one time. */
interface Group {
  seen: Seen[];
  t?: number;
}

const apart = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
type Place = { x: number; y: number; bunker?: string };
export const samePlace = (a: Place, b: Place) => (a.bunker && b.bunker ? a.bunker === b.bunker : apart(a, b) <= NEAR_FT);
const same: (a: Seen, b: Seen) => boolean = samePlace;
const middle = (v: number[]) => [...v].sort((a, b) => a - b)[v.length >> 1];
const whose = (list: Seen[]) => [...new Set(list.map((s) => s.c))];
const from = (list: Seen[], c: string) => list.some((s) => s.c === c);
const inStep = (e: TrackEvent) => e.kind === 'move' || e.kind === 'aim' || e.kind === 'cover';

/** Sightings by place, the one most scouts saw first. */
function places(list: Seen[]): Seen[][] {
  const out: Seen[][] = [];
  for (const s of list) {
    const g = out.find((q) => same(q[0], s));
    if (g) g.push(s);
    else out.push([s]);
  }
  return out.sort((a, b) => whose(b).length - whose(a).length);
}

/** `lead` = whose order and times to keep. `answer` = what someone picked for a split. */
export function blend(copies: Copy[], w: Who, where: Where, lead: string, answer: (splitId: string) => string | undefined = () => undefined): Blended {
  const key = `${w.team}:${w.player}`;
  const evsOf = (c: Copy) => c.p.events.filter((e) => e.team === w.team && e.player === w.player);
  const logged = copies.filter((c) => evsOf(c).length);
  const main = copies.find((c) => c.id === lead)!;
  // Nothing to fill in, and nobody to disagree: that copy as it is.
  if (!logged.some((c) => c !== main)) return { events: evsOf(main), steps: main.p.steps[key] ?? [], splits: [] };

  const splits: Split[] = [];
  const open: NonNullable<Blended['open']> = {};
  /** Sightings that were outvoted, or left open. */
  const lost = new Set<Seen>();
  const steps = new Map<string, Seen[]>();
  const rest = new Map<string, TrackEvent[]>();
  for (const c of copies) {
    const evs = evsOf(c);
    rest.set(c.id, evs.filter((e) => !inStep(e)));
    const seen: Seen[] = [];
    for (const beat of [...new Set(evs.filter(inStep).map((e) => e.beat))].sort((a, b) => a - b)) {
      const events = evs.filter((e) => e.beat === beat && inStep(e));
      const run = events.filter((e) => e.kind === 'move').at(-1);
      const { x, y } = run ?? seen.at(-1) ?? events[0];
      const own = c.p.steps[key]?.[beat - 1] ?? null;
      seen.push({ c: c.id, beat, own, x, y, bunker: where(x, y), ran: !!run, events, ...(own !== null && c.shift !== undefined && { t: own + c.shift }) });
    }
    steps.set(c.id, seen);
  }
  const all = [...steps.values()].flat();
  /** One scout logged them at both places, so they moved: it isn't two scouts who differ. */
  const wentBoth = (a: Seen, b: Seen) => [...steps.values()].some((l) => l.some((s) => s.ran && same(s, a)) && l.some((s) => s.ran && same(s, b)));
  /** Who's right, in the order they went: whoever was picked, else more than half. None = still open. */
  const settle = (what: 'breakout' | 'spot', sides: Seen[][], canVote = true): Seen[][] => {
    if (canVote && whose(sides[0]).length * 2 > whose(sides.flat()).length) {
      for (const s of sides.slice(1).flat()) lost.add(s);
      return [sides[0]];
    }
    const id = `${what}:${sides.map((g) => g[0].bunker ?? `${Math.round(g[0].x / NEAR_FT)},${Math.round(g[0].y / NEAR_FT)}`).sort().join('|')}`;
    const pick = answer(id);
    const won = (pick?.split(BOTH) ?? []).flatMap((c) => sides.filter((g) => from(g, c)).slice(0, 1));
    // Still listed once it's picked, so the pick can be changed. A pick for a log that no longer says so is asked again.
    splits.push({ id, what, options: sides.map((g) => ({ copies: whose(g), at: [g[0].x, g[0].y], path: g[0].events.find((e) => e.kind === 'move')?.path })), ...((won.length || pick === OPEN) && { pick }) });
    if (!won.length) open.spot = true;
    for (const s of sides.flat()) if (!won.some((g) => g.includes(s))) lost.add(s);
    return won;
  };

  // ---- The breakout: everyone's first Set, so it always lines up ----
  const first = all.filter((s) => s.beat === 1 && s.ran);
  // One scout has them somewhere, then here. Another starts here: they looked up late, and say nothing about before.
  const late = first.filter((s) => first.some((o) => !same(o, s) && steps.get(o.c)!.some((x) => x.beat > 1 && x.ran && same(x, s)) && !steps.get(s.c)!.some((x) => x.beat > 1 && same(x, o))));
  const broke = places(first.filter((s) => !late.includes(s)));
  const [start, second] = broke.length > 1 ? settle('breakout', broke) : broke;

  // ---- After it ----
  const later = all.filter((s) => s.beat > 1);
  const chain = later.filter((s) => s.c === lead);
  const groups: Group[] = [];
  for (const s of later.filter((x) => x.t !== undefined).sort((a, b) => a.t! - b.t!)) {
    // Never put before something the same scout logged earlier.
    const after = groups.reduce((n, g, i) => (from(g.seen, s.c) ? i : n), -1);
    const g = groups.find((q, i) => i > after && s.t! - q.t! < ONE && same(q.seen[0], s));
    if (g) g.seen.push(s);
    else groups.push({ seen: [s], t: s.t });
  }
  let then: Group[] = [];
  for (let i = 0, j = 1; i < groups.length; i = j, j = i + 1) {
    const clash = (a: Group, b: Group) => a.seen.some((s) => s.ran) && b.seen.some((s) => s.ran) && !same(a.seen[0], b.seen[0]) && !wentBoth(a.seen[0], b.seen[0]);
    while (j < groups.length && groups[j].t! - groups[i].t! < MOVED && groups.slice(i, j).every((g) => clash(g, groups[j]))) j++;
    if (j === i + 1) then.push(groups[i]);
    else {
      const won = settle('spot', places(groups.slice(i, j).flatMap((g) => g.seen)), groups[j - 1].t! - groups[i].t! <= CLASH);
      for (const seen of won) then.push({ seen, t: seen[0].t });
    }
  }
  // The lead's own steps with no time keep their place in its order. What only others saw around then has none.
  for (const s of chain) {
    if (s.t !== undefined) continue;
    const before = chain.filter((x) => x.beat < s.beat && x.t !== undefined).at(-1)?.t ?? -Infinity;
    const next = chain.find((x) => x.beat > s.beat && x.t !== undefined)?.t ?? Infinity;
    then = then.filter((g) => g.t === undefined || g.t <= before || g.t >= next || from(g.seen, lead));
    const at = then.findIndex((g) => g.t !== undefined && g.t >= next);
    then.splice(at < 0 ? then.length : at, 0, { seen: [s] });
  }
  // With no times to go by at all: whoever logged the most, in their own order.
  if (!then.length && !open.spot) then = (copies.map((c) => steps.get(c.id)!.filter((s) => s.beat > 1)).sort((a, b) => b.length - a.length)[0] ?? []).map((s) => ({ seen: [s] }));
  // "Both": they broke to one, and moved on to the other before anyone could tell when.
  if (second) then.unshift({ seen: second });
  // Seen again where they already were, by someone else: they never left.
  const opening: Group | undefined = start && { seen: [...start] };
  const joined: Group[] = opening ? [opening] : [];
  for (const g of then) {
    const prev = joined.at(-1);
    if (prev && same(prev.seen[0], g.seen[0]) && !from(g.seen, lead) && (g.seen.every((s) => !s.ran) || !g.seen.some((s) => from(prev.seen, s.c)))) prev.seen.push(...g.seen);
    else joined.push(g);
  }
  then = opening ? joined.slice(1) : joined;
  for (const s of late) then.find((g) => same(g.seen[0], s))?.seen.push(s);

  // ---- Out ----
  const outs = copies.flatMap((c) => {
    const e = rest.get(c.id)!.find((x) => x.kind === 'out');
    return e ? [{ c: c.id, e, t: e.t === undefined || c.shift === undefined ? undefined : e.t + c.shift }] : [];
  });
  let out: (typeof outs)[number] | undefined;
  if (outs.length) {
    const past = outs.filter((o) => o.e.phase > 0);
    // A scout who hadn't Set their breakout only has the app's guess (`nowIn`): it's no vote against one who knew.
    const guessed = (o: (typeof outs)[number]) => !copies.find((c) => c.id === o.c)!.p.steps[key]?.length && (o.e.t ?? 0) > GUESS;
    const early = outs.filter((o) => o.e.phase === 0 && !(past.length && guessed(o)));
    const times = outs.flatMap((o) => o.t ?? []);
    const when = times.length ? middle(times) : undefined;
    // Only seeing them do something afterwards says they were still in. Seeing no out says nothing.
    const isAfter = (s: { t?: number }) => (when !== undefined && s.t !== undefined ? s.t > when + STILL_IN : !past.length);
    const alive = whose(later.filter((s) => !outs.some((o) => o.c === s.c) && isAfter(s)));
    const sure = outs.length > alive.length;
    const was = sure ? undefined : answer('out');
    const [went, stayed] = [outs.some((o) => o.c === was), alive.some((c) => c === was)];
    if (!sure) splits.push({ id: 'out', what: 'out', options: [{ copies: outs.map((o) => o.c), yes: true }, { copies: alive, yes: false }], ...((went || stayed || was === OPEN) && { pick: was }) });
    if (sure || went) {
      // On the break or later is a question of its own. Either way, they were out.
      const most = early.length > past.length ? early : past.length > early.length ? past : undefined;
      const whenPick = most ? undefined : answer('when');
      const picked = outs.find((o) => o.c === whenPick);
      if (!most) splits.push({ id: 'when', what: 'when', options: [{ copies: early.map((o) => o.c), yes: true }, { copies: past.map((o) => o.c), yes: false }], ...((picked || whenPick === OPEN) && { pick: whenPick }) });
      const among = most ?? outs;
      out = picked ?? among.find((o) => o.c === lead) ?? among[0];
      const by = out.c;
      const before = (g: Group) => from(g.seen, by) || (out!.e.phase > 0 && (g.t === undefined || !isAfter(g)));
      then = then.filter(before);
      if (opening) opening.seen = opening.seen.filter((s) => s.beat === 1 || before({ seen: [s], t: s.t }));
      // Hit on a run: nothing comes after that run.
      const hit = out.e.spotUnknown ? then.findIndex((g) => g.seen.some((s) => s.c === by && s.beat === out!.e.beat && s.ran)) : -1;
      if (hit >= 0) then = then.slice(0, hit + 1);
    } else if (!stayed) open.out = true;
  }

  // ---- Written down as one player's steps ----
  const events: TrackEvent[] = [];
  const times: Array<number | null> = [];
  let stand: { x: number; y: number } | undefined;
  /** Which step each copy's own step ended up in. */
  const now = new Map<Seen, number>();
  const put = (seen: Seen[], beat: number) => {
    const best = seen.find((s) => s.c === lead) ?? seen.find((s) => s.ran) ?? seen[0];
    const phase = beat === 1 ? 0 : best.events[0].phase || 1;
    for (const s of seen) now.set(s, beat);
    const ways = new Set<string | undefined>();
    for (const e of best.events) {
      const { path, ...bare } = e;
      // A route drawn from somewhere they turned out not to be isn't theirs.
      const joins = path && (beat === 1 || (stand && apart(stand, { x: path[0], y: path[1] }) <= NEAR_FT));
      events.push({ ...bare, ...(joins && { path }), beat, phase });
      ways.add(e.shot?.way);
    }
    // Two scouts can each see a different side of a bunker being shot from: both are true.
    for (const e of seen.flatMap((s) => (s === best ? [] : s.events))) {
      if (e.kind !== 'aim' || !e.shot?.still || ways.has(e.shot.way)) continue;
      ways.add(e.shot.way);
      // From where they broke to, but after the break: it isn't a shot off the break.
      events.push({ ...e, x: best.x, y: best.y, beat, phase: beat === 1 ? e.phase : phase });
    }
    stand = best;
    // "Both" can be in another order than the lead's times: then they're wrong.
    const before = Math.max(0, ...times.map((x) => x ?? 0));
    times[beat - 1] = beat > 1 && best.c === lead && (best.own ?? 0) >= before ? best.own : null;
  };
  const still = all.find((s) => s.c === lead && s.beat === 1 && !s.ran);
  if (opening) put(opening.seen, 1);
  else if (still) put([still], 1);
  then.forEach((g, i) => put(g.seen, i + 2));
  // Steps that were Set with nothing in them stay the lead's own.
  const set = events.length ? Array.from(times, (t) => t ?? null) : main.p.steps[key] ?? [];

  /** An out, a penalty, or a note, in the step it belongs to now. */
  const place = (e: TrackEvent, c: string): TrackEvent => {
    const theirs = steps.get(c)!;
    const own = now.get(theirs.find((s) => s.beat === e.beat)!);
    // Still where they broke to, in a later step of that scout's own: it comes after the breakout.
    const at = own && (own > 1 || e.beat === 1) ? own : e.phase === 0 ? 1 : set.length + 1;
    const { t, ...bare } = e;
    const put = { ...bare, beat: at, ...(c === lead && t !== undefined && { t }) };
    const last = theirs.filter((s) => s.ran && s.beat <= e.beat).at(-1);
    // Logged at a place that was outvoted, or by someone who never saw where they were.
    if (e.spotUnknown || (last && !lost.has(last))) return put;
    // A total counts the bunker a call was made at, so one nobody can stand behind has none.
    if (e.fact) return { ...put, ...(stand && { x: stand.x, y: stand.y }), spotUnknown: true };
    return stand && last ? { ...put, x: stand.x, y: stand.y } : { ...put, ...(stand && { x: stand.x, y: stand.y }), ...(e.kind === 'out' && { spotUnknown: true }) };
  };
  if (out) events.push(place(out.e, out.c));
  /** The step a call about them was made in: the last place that scout saw them by then. Undefined = they never saw them. */
  const stepOf = (e: TrackEvent, c: string): number | undefined => {
    const theirs = steps.get(c)!.filter((s) => s.beat <= e.beat);
    if (!theirs.length) return e.phase === 0 ? 1 : undefined;
    const kept = theirs.map((s) => now.has(s)).lastIndexOf(true);
    // Seen somewhere that was outvoted, or left open: the step that would have been.
    const at = (kept < 0 ? 0 : now.get(theirs[kept])!) + theirs.length - 1 - kept;
    return Math.min(at, Math.max(1, set.length));
  };
  // Things worth counting: two scouts calling one in the same step saw the same thing, so each step keeps the most any one
  // scout called. A scout who never saw where they were can't say it was another one.
  const calls: Array<{ e: TrackEvent; step?: number }> = [];
  for (const c of [main, ...copies.filter((x) => x !== main)]) {
    const others = [...calls];
    const theirs = rest.get(c.id)!.filter((e) => e.fact).map((e) => ({ step: stepOf(e, c.id), e: place(e, c.id) }));
    for (const f of theirs.sort((a, b) => Number(a.step === undefined) - Number(b.step === undefined))) {
      const alike = (o: (typeof calls)[number]) => o.e.fact === f.e.fact;
      const exact = others.findIndex((o) => alike(o) && o.step === f.step);
      const i = exact >= 0 ? exact : others.findIndex((o) => alike(o) && (o.step === undefined || f.step === undefined));
      if (i < 0) calls.push(f);
      else {
        const [o] = others.splice(i, 1);
        // The same call, from someone who knew where.
        if (o.step === undefined || (o.e.spotUnknown && !f.e.spotUnknown)) calls[calls.indexOf(o)] = f;
      }
    }
  }
  events.push(...calls.map((f) => ({ ...f.e, ...(f.step && { beat: f.step }) })));
  // Penalties from the first scout who has any: two scouts' can't be told apart. Everyone's notes, once each.
  for (const c of [main, ...copies.filter((x) => x !== main)]) {
    const had = events.filter((e) => e.kind === 'penalty' || e.kind === 'note');
    for (const e of rest.get(c.id)!) if (e.kind !== 'out' && !e.fact && !had.some((x) => x.kind === e.kind && (e.kind === 'penalty' || x.text === e.text))) events.push(place(e, c.id));
  }
  return { events, steps: set, splits, ...(Object.keys(open).length && { open }) };
}
