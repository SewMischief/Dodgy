import { useEffect, useRef, useState } from 'react';
import { type PlacedOutline, bunkerAt, runSpot } from './select';
import { type Dot, type Move, type Press, type Pt, type Tail, type Way, HOLD, SWIPE, along, dotsOf, dragDot, dragTail, endTail, gap, marks, newRun, redraw, runOn, shootHere, shotAt, smooth, spot, spotAt, tailOf } from './runs';

// Fingers on the field and on Shoot, turned into runs and shots for the picked player (Goldy's playtests, Dec 27):
// - Drag a player: they run where you draw. Again: they run on. Back along the line: shorter.
// - Start on the picked player's line: draw that part again. From the ring where the run began: all of it.
// - Shoot fires from where they are: a tap is one point, held on a run is a stretch. Its dots can be dragged.
// - Breakouts: tap the picked player's line, or the player at the end of it, to say what they do from there (the screen's buttons).
// - Tap a shot, then its X, to remove it. Only the picked player's shots answer.
// - Hold a player still, then let go, to open a step that's already set. Moving after all is a run.
// - Tap a bunker to send the picked player there. Two fingers zoom, and are never a run.
// - While an Apple Pencil is down, touches are the hand holding it: only the Pencil counts.
// The screen keeps the players and saves; nothing here knows what they belong to.

export interface Runner {
  at: Pt;
  out?: boolean;
}
export interface RunHost {
  /** Screen pixels per foot, and a touch as a spot on the field. */
  scale: number;
  toField: (x: number, y: number) => Pt;
  /** Whether a spot on the field is on the glass, with room around it. */
  inView: (p: Pt) => boolean;
  runners: Runner[];
  picked: number;
  pick: (i: number) => void;
  name: (i: number) => string;
  /** What a runner does in the step being worked on, and where they started it. */
  move: (i: number) => Move;
  start: (i: number) => Pt;
  /** Why this player can't be changed right now (their step is set), if they can't. */
  locked: (i: number) => string | undefined;
  /** Whether holding this player would open a set step, and doing it. */
  canHold: (i: number) => boolean;
  hold: (i: number) => void;
  /** An aim that may be just looking: it can be removed like a shot, but it isn't one. */
  aim?: (i: number) => Pt | undefined;
  /** Targets already on the field, so a new one doesn't land on them. */
  taken: () => Pt[];
  /** Scout: Shoot saves only which way. What a swipe on it (pixels) means for this runner. */
  way?: (i: number, dx: number, dy: number) => Way;
  /** Breakouts: a tap on the picked player's line picks that spot. */
  spots?: boolean;
  bunkers: PlacedOutline[];
  /** Saves a change as one Undo, and says what it was. */
  save: (i: number, m: Move, said: string, dropAim?: boolean) => void;
  say: (text: string) => void;
  /** Two fingers: `from` is null as they come down. */
  pinch: (now: { x: number; y: number; d: number }, first: boolean) => void;
  /** A touch the screen handles itself (it was playing): true ends it there. */
  busy: () => boolean;
}

/** The aim line's number, among the shots. */
const AIM = -1;
/** A spot on the run, and no shot. */
const SPOT = -2;
interface Drag {
  id: number;
  i: number;
  kind: 'run' | 'tail' | 'line' | 'dot';
  /** Where the finger came down, and is now, on the glass. */
  x: number;
  y: number;
  cx: number;
  cy: number;
  /** Moved enough to be a drag, not a tap. */
  far: boolean;
  /** Held still long enough to open a set step once the finger lifts. */
  held?: boolean;
  /** The move before the drag. */
  was: Move;
  pts: Pt[];
  press: Press[];
  tail?: Tail;
  /** Where on the line a redraw began. */
  from?: number;
  dot?: Dot;
}
/** How a way reads in a message. */
export const WAY: Record<Way, string> = { L: 'left', S: 'straight', R: 'right' };
const DID = { end: 'end moved', short: 'run shortened', on: 'ran on' };

export function useRunDrags(host: RunHost) {
  const h = useRef(host);
  h.current = host;
  const [, setTick] = useState(0);
  const redrawScreen = () => setTick((n) => n + 1);
  const drag = useRef<Drag | null>(null);
  const tap = useRef<null | { picked: number; p: Pt; x: number; y: number; id: number; /** The end of the run was picked already. */ end: boolean }>(null);
  const holding = useRef(0);
  useEffect(() => () => window.clearTimeout(holding.current), []);
  const fingers = useRef(new Map<number, [number, number]>());
  const zooming = useRef(false);
  /** The Pencil that's on the field, if one is. */
  const pen = useRef<number | null>(null);
  const shoot = useRef<null | { down: number; used: boolean; x: number; y: number; dx: number; dy: number; tapped: number }>(null);
  const [sel, setSel] = useState<null | { i: number; n: number; at: Pt; /** Where on the run, when that's what was tapped. */ f?: number }>(null);

  /** A finger on Shoot has moved enough to be a swipe. */
  const swiping = () => !!shoot.current && Math.hypot(shoot.current.dx, shoot.current.dy) >= SWIPE;
  /** What the finger on Shoot means so far: where it swiped, or else the arrow it came down on. Neither is straight. */
  const swipe = (i: number) => {
    const { way } = h.current;
    const { dx, dy, tapped } = shoot.current ?? { dx: 0, dy: 0, tapped: 0 };
    const slid = way?.(i, dx, dy);
    return slid === 'S' ? way?.(i, 0, tapped) : slid;
  };
  /** Scout: the shots this drag added (the last ones) went the way Shoot was swiped for each. */
  const withWays = (m: Move, d: Drag): Move => {
    if (!h.current.way || !d.press.length) return m;
    const first = m.shots.length - d.press.length;
    return { ...m, shots: m.shots.map((s, n) => (n < first ? s : { ...s, way: (d.press[n - first].up === undefined ? swipe(d.i) : d.press[n - first].way) ?? 'S' })) };
  };

  /** What the drag has made of the move so far. */
  const result = (d: Drag): { move: Move; said: string } => {
    const { scale, taken, name } = h.current;
    const who = name(d.i);
    if (!d.far) return { move: d.was, said: '' };
    if (d.kind === 'dot') return { move: dragDot(d.was, d.dot!, d.pts[d.pts.length - 1]), said: `${who} ${d.dot!.k === 'to' ? 'shot moved' : 'shooting changed'}` };
    if (d.kind === 'line') return { move: redraw(d.was, d.from!, d.pts, scale), said: `${who} part redrawn` };
    if (d.kind === 'tail') {
      const { move, did } = endTail(d.was, d.tail!, d.press, scale, taken());
      return { move: did === 'on' ? withWays(move, d) : move, said: `${who} ${DID[did]}${d.press.length ? ' and shot' : ''}` };
    }
    const took = marks(d.pts, d.press);
    const delay = !d.was.path.length && d.was.shots.some((s) => s.still);
    return {
      move: withWays(newRun(d.was, smooth(d.pts, scale), took, taken()), d),
      said: `${who} ${delay ? 'delayed, then ran' : d.was.path.length ? 'run redone' : 'ran'}${took.length ? ' and shot' : ''}`,
    };
  };

  const dots = (): Dot[] => {
    const { picked, runners, move, scale, locked, way } = h.current;
    // Scout's shots are plain arrows (Goldy, Dec 28): a tap and its X, or another swipe, changes one.
    return way || picked < 0 || runners[picked].out || locked(picked) ? [] : dotsOf(move(picked), runners.map((r) => r.at), scale);
  };
  /** The X beside a tapped shot, wherever it's clearest and on the glass. */
  const cross = (): Pt | null => {
    if (!sel || sel.n === SPOT) return null;
    const { scale, runners, inView } = h.current;
    const busy = [...dots().map((d) => d.at), ...runners.map((r) => r.at)];
    let best: Pt = sel.at;
    let bs = -Infinity;
    for (let k = 0; k < 8; k++) {
      const p: Pt = [sel.at[0] + (34 / scale) * Math.cos((k * Math.PI) / 4), sel.at[1] + (34 / scale) * Math.sin((k * Math.PI) / 4)];
      const room = Math.min(60 / scale, ...busy.map((o) => gap(o, p))) - (inView(p) ? 0 : 1000);
      if (room > bs + 0.01) {
        bs = room;
        best = p;
      }
    }
    return best;
  };
  const removeShot = () => {
    const { move, name, save } = h.current;
    const { i, n } = sel!;
    const m = move(i);
    setSel(null);
    if (n === AIM) save(i, m, `${name(i)} aim removed`, true);
    else save(i, { ...m, shots: m.shots.filter((_, k) => k !== n) }, `${name(i)} shot removed`);
  };
  const shotUnder = (p: Pt, i: number) => {
    const { move, start, scale, bunkers, aim, runners, way } = h.current;
    const m = move(i);
    // Over a bunker, the closer of the shot's line and the bunker's middle was meant.
    const b = bunkerAt(p[0], p[1], bunkers, Math.max(1, 8 / scale));
    const reach = b ? Math.min(12, gap([b.x, b.y], p) * scale) : 12;
    const on = h.current.spots ? spotAt(m, p, scale) : undefined;
    const found = shotAt(m, start(i), p, way ? m.shots.map((s, n) => ({ n, k: 'to', at: [s.tx, s.ty] })) : dots(), scale, reach);
    if (found?.f !== undefined && h.current.spots) return { ...found, f: on && m.shots[found.n].a !== m.shots[found.n].b ? on.f : found.f };
    if (found) delete found.f;
    // Where a shot leaves the run, the closer one was meant, and the run when it's a tie.
    if (on && on.off < reach + 2 && (!found || (gap(found.at, p) * scale >= on.off - 0.5 && gap([m.shots[found.n].tx, m.shots[found.n].ty], p) * scale > 22))) return { n: SPOT, at: spot(m.path, on.f), f: on.f };
    const looks = aim?.(i);
    if (found || !looks) return found;
    const l: Pt[] = [runners[i].at, looks];
    const at = spot(l, along(p, l));
    return gap(at, p) * scale < reach ? { n: AIM, at } : undefined;
  };

  /** Sends the picked player to a bunker, tucked behind the side they came from. */
  const send = (i: number, b: PlacedOutline) => {
    const { runners, move, taken, save, say, name, locked } = h.current;
    const no = locked(i);
    if (no) return say(no);
    const from = runners[i].at;
    const to = runSpot(b, from);
    if (gap(from, to) < 2) return say(`${name(i)} is there already`);
    save(i, runOn(move(i), [from, to], [], taken()), `${name(i)} sent there`);
  };

  /** A tap: on a shot, on a bunker, or on open field. A player's own circle always wins. */
  const tapped = (p: Pt, was: number, end: boolean) => {
    const { runners, scale, pick, bunkers, locked } = h.current;
    const d = drag.current;
    const away = Math.min(...runners.map((r) => gap(r.at, p))) * scale;
    const can = was >= 0 && !runners[was].out;
    if (d?.kind === 'dot' || (can && away > 16)) {
      const i = d?.kind === 'dot' ? d.i : was;
      const found = locked(i) ? undefined : shotUnder(p, i);
      if (found) return setSel({ i, ...found });
    }
    if (can && h.current.spots && !locked(was)) {
      const { path } = h.current.move(was);
      const others = Math.min(...runners.map((r, i) => (i === was ? Infinity : gap(r.at, p))));
      const near = (f: number) => path.length > 0 && gap(spot(path, f), p) * scale <= 16 && gap(spot(path, f), p) < others;
      // Their own circle is the end of the run, and the ring is the start, even where someone stands beside it.
      const f = near(1) ? 1 : near(0) ? 0 : undefined;
      if (f !== undefined) return f === 1 && end ? undefined : setSel({ i: was, n: SPOT, at: spot(path, f), f });
    }
    const b = can && away > 16 ? bunkerAt(p[0], p[1], bunkers, Math.max(1, 8 / scale)) : undefined;
    if (b) send(was, b);
    else if (d) pick(d.i);
    else if (away > Math.max(28, 3.6 * scale)) pick(-1);
  };

  /** Drops what a finger was doing, with nothing saved. */
  const letGo = () => {
    window.clearTimeout(holding.current);
    if (drag.current?.far && tap.current) h.current.pick(tap.current.picked);
    drag.current = null;
    tap.current = null;
    zooming.current = false;
  };
  const startPinch = () => {
    const d = drag.current;
    // Well into a drag, a second finger on the field is a stray one.
    if (d && Math.hypot(d.cx - d.x, d.cy - d.y) > 24) return;
    letGo();
    zooming.current = true;
    h.current.pinch(middle(), true);
    redrawScreen();
  };
  const middle = () => {
    const [a, b] = [...fingers.current.values()];
    return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1 };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'touch' && pen.current !== null) return;
    if (e.pointerType === 'pen') {
      // A palm often lands first: what it began is dropped, and it's ignored until it lifts.
      letGo();
      fingers.current.clear();
      pen.current = e.pointerId;
    }
    e.currentTarget.setPointerCapture?.(e.pointerId);
    fingers.current.set(e.pointerId, [e.clientX, e.clientY]);
    const { busy, toField, scale, runners, picked, move, start, locked, canHold } = h.current;
    if (fingers.current.size === 1 && busy()) return;
    if (fingers.current.size === 2 && !zooming.current) {
      setSel(null);
      return startPinch();
    }
    if (drag.current || zooming.current || fingers.current.size > 1) return;
    const p = toField(e.clientX, e.clientY);
    const x = cross();
    if (x && gap(x, p) * scale < 22) return removeShot();
    setSel(null);
    tap.current = { picked, p, x: e.clientX, y: e.clientY, id: e.pointerId, end: sel?.f === 1 };
    const held = shoot.current;
    const begin = (d: Pick<Drag, 'i' | 'kind'> & Partial<Drag>) => {
      drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, cx: e.clientX, cy: e.clientY, far: false, was: move(d.i), pts: [p], press: [], ...d };
      redrawScreen();
    };
    const closest = Math.min(...runners.map((r) => gap(r.at, p)));
    if (picked >= 0 && !runners[picked].out && !held && !locked(picked)) {
      const dot = dots()
        .map((d) => ({ d, off: gap(d.at, p) }))
        .sort((a, b) => a.off - b.off)[0];
      if (dot && dot.off < 22 / scale && (dot.off < 9 / scale || dot.off < closest)) return begin({ i: picked, kind: 'dot', dot: dot.d });
      const { path } = move(picked);
      if (path.length) {
        const ring = gap(path[0], p);
        if (ring < 16 / scale && ring < closest) return begin({ i: picked, kind: 'run', pts: [start(picked)] });
        const f = along(p, path);
        if (gap(spot(path, f), p) < 18 / scale && closest > 20 / scale) return begin({ i: picked, kind: 'line', from: f });
      }
    }
    let i = -1;
    let bd = Math.max(3.6, 28 / scale);
    runners.forEach((r, k) => {
      const d = gap(r.at, p);
      if (d < bd) {
        bd = d;
        i = k;
      }
    });
    if (i < 0) return;
    // Someone who's out only answers a hold, to put one of their steps right.
    if (runners[i].out && !canHold(i)) return h.current.pick(i);
    if (held) held.used = true;
    const press = held ? [{ at: 0, down: held.down }] : [];
    const m = move(i);
    if (m.path.length) begin({ i, kind: 'tail', tail: tailOf(m), press });
    else begin({ i, kind: 'run', pts: [start(i)], press });
    window.clearTimeout(holding.current);
    if (!held && canHold(i)) {
      const d = drag.current!;
      holding.current = window.setTimeout(() => {
        if (drag.current !== d || d.far || d.press.length) return;
        d.held = true;
        redrawScreen();
      }, HOLD);
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!fingers.current.has(e.pointerId)) return;
    fingers.current.set(e.pointerId, [e.clientX, e.clientY]);
    if (zooming.current) {
      if (fingers.current.size > 1) h.current.pinch(middle(), false);
      return;
    }
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    [d.cx, d.cy] = [e.clientX, e.clientY];
    d.far ||= Math.hypot(d.cx - d.x, d.cy - d.y) > (d.kind === 'dot' || d.kind === 'line' ? 7 : 9);
    if (!d.far) return;
    d.held = false;
    const no = h.current.locked(d.i);
    if (no) {
      drag.current = null;
      h.current.say(no);
      return redrawScreen();
    }
    h.current.pick(d.i);
    const p = h.current.toField(e.clientX, e.clientY);
    if (d.tail) dragTail(d.tail, p, h.current.scale);
    else d.pts.push(p);
    redrawScreen();
  };

  const onPointerUp = (e: React.PointerEvent) => {
    fingers.current.delete(e.pointerId);
    if (pen.current === e.pointerId) pen.current = null;
    if (zooming.current) {
      if (!fingers.current.size) zooming.current = false;
      return;
    }
    const lifted = e.type === 'pointerup';
    const t = tap.current;
    if (t?.id === e.pointerId) {
      tap.current = null;
      if (lifted && !drag.current?.far && Math.hypot(e.clientX - t.x, e.clientY - t.y) <= 9) {
        if (drag.current?.held) h.current.hold(drag.current.i);
        else tapped(t.p, t.picked, t.end);
      }
    }
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (lifted && d.far) {
      const { move, said } = result(d);
      h.current.save(d.i, move, said);
    }
    redrawScreen();
  };

  const trail = (d: Drag) => (d.tail ? d.tail.pts : d.pts).length - 1;
  const shootDown = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const d = drag.current;
    if (d && d.kind !== 'run' && d.kind !== 'tail') return;
    if (!h.current.way) setSel(null);
    shoot.current = { down: performance.now(), used: !!d, x: e.clientX, y: e.clientY, dx: 0, dy: 0, tapped: Number((e.target as Element).closest<HTMLElement>('[data-swipe]')?.dataset.swipe ?? 0) * SWIPE };
    if (d) d.held = false;
    d?.press.push({ at: trail(d), down: shoot.current.down });
    redrawScreen();
  };
  const shootMove = (e: React.PointerEvent) => {
    const s = shoot.current;
    if (!s || !h.current.way) return;
    [s.dx, s.dy] = [e.clientX - s.x, e.clientY - s.y];
    redrawScreen();
  };
  /**
   * Scout: what lifting the finger from Shoot now would leave. A swipe always sets the side (Goldy, Dec 28): of the
   * shot that was tapped, else of the last one in this step, else of a new one. No swipe is a straight shot from where
   * they stand. A shot from before the run is over, so neither changes it unless it was tapped.
   */
  const swung = (): Move | null => {
    const { picked, runners, move, start, locked } = h.current;
    const way = picked < 0 || runners[picked].out || locked(picked) || shoot.current?.used ? undefined : swipe(picked);
    if (!way) return null;
    const m = move(picked);
    const f = m.path.length ? 1 : 0;
    const here = m.shots.findIndex((s) => s.still && s.a === f);
    const last = m.shots.reduce((k, s, i) => (s.still && s.a < f ? k : k < 0 || s.a >= m.shots[k].a ? i : k), -1);
    const n = sel?.i === picked && sel.n >= 0 ? sel.n : here >= 0 || way === 'S' ? here : last;
    if (m.shots[n]) return { ...m, shots: m.shots.map((s, k) => (k === n ? { ...s, way } : s)) };
    const { shots } = shootHere(m, start(picked));
    return { ...m, shots: [...m.shots, { ...shots[shots.length - 1], way }] };
  };
  const shootTap = () => {
    const { picked, runners, move, start, taken, save, say, name, locked, way } = h.current;
    setSel(null);
    if (picked < 0) return say('Tap a player first');
    if (runners[picked].out) return say(`${name(picked)} is out`);
    const no = locked(picked);
    if (no) return say(no);
    if (!way) return save(picked, shootHere(move(picked), start(picked), taken()), `${name(picked)} shot standing`);
    const next = swung();
    if (!next) return;
    // The same way again isn't a change.
    if (next.shots.every((q, k) => q.way === move(picked).shots[k]?.way)) return;
    // The arrow by them says what changed, and a message could cover it.
    save(picked, next, '');
  };
  const shootUp = (e: React.PointerEvent) => {
    const s = shoot.current;
    if (!s) return;
    const d = drag.current;
    const q = d?.press.at(-1);
    if (d && q && q.up === undefined) {
      q.up = performance.now();
      q.end = trail(d);
      q.way = swipe(d.i);
    }
    // An iPhone or iPad can take a swipe over partway, thinking it's a scroll. Which way it went is already clear.
    if (!s.used && (e.type === 'pointerup' || (h.current.way && swiping()))) shootTap();
    shoot.current = null;
    redrawScreen();
  };

  const d = drag.current;
  return {
    field: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp },
    shoot: { onPointerDown: shootDown, onPointerMove: shootMove, onPointerUp: shootUp, onPointerCancel: shootUp },
    shootTap,
    shooting: !!shoot.current,
    /** Scout: what the picked player's move becomes if the finger lifts from Shoot now. */
    next: shoot.current && !d && h.current.way ? swung() : null,
    /** Scout: which way the finger on Shoot means for them. */
    way: shoot.current && h.current.picked >= 0 ? swipe(h.current.picked) : undefined,
    /** A finger is dragging this player (or their shot): what it makes of their move right now. */
    live: d?.far ? { i: d.i, kind: d.kind, move: result(d).move, start: h.current.start(d.i) } : null,
    /** A player held long enough to open their set step, once the finger lifts. Or -1. */
    held: d?.held ? d.i : -1,
    /** A tapped shot, and where its X goes. */
    sel: sel && { ...sel, cross: cross() },
    unselect: () => setSel(null),
    /** Keeps this spot on the picked player's run picked, after a change to it. */
    pickSpot: (f: number) => setSel({ i: h.current.picked, n: SPOT, at: spot(h.current.move(h.current.picked).path, f), f }),
    /** A finger is on the field or on Shoot, so buttons that change the step wait. */
    busy: !!d || zooming.current,
    dots,
  };
}
