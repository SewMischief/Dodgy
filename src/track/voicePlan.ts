// What voice calls would add to a point, worked out before anything is saved, so the person sees it first
// (Goldy: never guess; anything not understood stays plain text to fix). Nothing here removes or changes what's
// already logged: a call about something already recorded is shown as "already in", and a call that clashes with
// it stays plain text with the reason.

import { FIELD_LENGTH, FIELD_WIDTH } from '../lib/types';
import { newId } from '../lib/store';
import { pkey, setResult, stateAt, teamSide } from './logic';
import { endAt, fromTalk, isOwn, type Own } from './ownSteps';
import { PENALTY_LABEL, type Match, type Phase, type Point, type TeamKey, type TrackEvent } from './types';
import { parseLines, pointSaid, type Call, type Ctx } from './voice';
import { FACT_INFO } from './voiceWords';

export interface PlanRow {
  /**
   * add = will be added; fix = changes something already saved (off until the person ticks it); already = it's in
   * already; note = a general note, kept as text; skip = stays plain text (why says why).
   */
  status: 'add' | 'fix' | 'already' | 'note' | 'skip';
  label: string;
  why?: string;
  /** A name was only nearly heard (these words): off until the person ticks it. */
  near?: string[];
  /** The bunker could be another one (this says which): off until it's turned on. */
  maybe?: string;
  /** The row this one adds to ("shot by Holland" after "Moran out"): off when that row is off. */
  needs?: number;
}

/** Whether a row comes up switched on. Changes to saved data, and anything it isn't sure of, wait for the person. */
export const startsOn = (r?: PlanRow) => r?.status === 'add' && !r.near && !r.maybe;

export interface Plan {
  rows: PlanRow[];
  events: TrackEvent[];
  beats: Point['beats'];
  /** Where the screen should be after (the last moment a call landed on). */
  end: { phase: Phase; beat: number };
  winner?: TeamKey | 'none';
  /** Fixes: saved actions to take back, and saved actions to change. */
  removes: string[];
  patches: Array<{ id: string; patch: Partial<TrackEvent> }>;
}

const PH_SHORT = ['Breakout', 'Mid game', 'Close-out'];
const clamp = (x: number, y: number): [number, number] => [Math.max(0, Math.min(FIELD_LENGTH, x)), Math.max(0, Math.min(FIELD_WIDTH, y))];

interface PlanOpts {
  staff?: string;
  /** Names a player for labels. */
  pname: (k: TeamKey, id: string) => string;
  teamName: (k: TeamKey) => string;
  newId?: () => string;
  general?: boolean;
  placeName?: (x: number, y: number) => string | undefined;
  /** These are the lines the person left on, so a later one takes nothing back. */
  ticked?: boolean;
}

/**
 * What a talk would do, point by point. A line is about the point it names ("point 3, ..."), else the one the talk was
 * made in. Lines about the same point are planned together, in the order said, so "shot by" finds its out.
 */
export function planTalk(
  lines: string[],
  points: Point[],
  opts: PlanOpts & {
    /** The point the talk was made in (its id). Unset for notes on the whole game. */
    about?: string;
    /** The moment it was made (live). Unset when it's told after, so it starts at the break. */
    at?: { phase: Phase; beat: number };
    /** Who and what can be named in a point. The picked player only counts in the talk's own point (`own`). */
    ctx: (p: Point, own: boolean) => Ctx;
  },
): { rows: PlanRow[]; parts: Array<{ pid: string; plan: Plan }> } {
  const rows: PlanRow[] = [];
  const parts: Array<{ pid: string; plan: Plan }> = [];
  const groups = new Map<number, number[]>();
  const here = points.findIndex((p) => p.id === opts.about);
  /** The other point named last. */
  let other = 0;
  const after = new Map<number, number>();
  lines.forEach((line, i) => {
    const n = pointSaid(line);
    if (n) other = n === here + 1 ? 0 : n;
    else if (/\bthis point\b/i.test(line)) other = 0;
    const k = n ? n - 1 : here;
    if (n && !points[k]?.started) rows[i] = { status: 'skip', label: line, why: points[k] ? `Point ${n} hasn’t started` : `There’s no point ${n}` };
    // Before a point starts, nobody has done anything in it.
    else if (!points[k]?.started) rows[i] = { status: 'note', label: 'Note' };
    else {
      groups.set(k, [...(groups.get(k) ?? []), i]);
      if (!n && other) after.set(i, other);
    }
  });
  for (const [k, at] of groups) {
    const p = points[k];
    const own = k === here;
    const live = own ? opts.at : undefined;
    // With no team moments, a part of the point that's named means all of it.
    const plan = planCalls(
      isOwn(p) ? { ...p, beats: [900, 900, 900] } : p,
      parseLines(at.map((i) => lines[i]), opts.ctx(p, own)),
      !live ? { phase: 0, beat: 1 } : isOwn(p) ? { phase: p.beats[2] ? 2 : 1, beat: 900 } : live,
      opts,
    );
    plan.rows.forEach((r, j) => {
      const i = at[j];
      const said = after.get(i);
      rows[i] = {
        ...r,
        label: own || r.status === 'note' ? r.label : `Point ${k + 1} · ${r.label}`,
        ...(r.needs !== undefined && { needs: at[r.needs] }),
        ...(said && r.status === 'add' && { maybe: r.maybe ?? `only if it’s about this point, not point ${said}` }),
      };
    });
    parts.push({ pid: p.id, plan });
  }
  return { rows, parts };
}

/**
 * The game with what a talk does saved in it. `live`: the point it was made in, as it happened, and `t` when that was. A
 * finished point's result changes as it does by hand: the ends after it follow, and how it ended isn't known any more.
 * A point still going isn't ended here.
 */
export function withTalk(m: Match, parts: Array<{ pid: string; plan: Plan }>, { live, t }: { live?: string; t?: number }): Match {
  const points = m.points.map((p) => {
    const plan = parts.find((x) => x.pid === p.id)?.plan;
    if (!plan) return p;
    const fixed = p.events.filter((e) => !plan.removes.includes(e.id));
    if (!isOwn(p)) {
      const events = fixed.map((e) => {
        const fix = plan.patches.find((x) => x.id === e.id);
        return fix ? { ...e, ...fix.patch } : e;
      });
      return { ...p, events: [...events, ...plan.events], beats: plan.beats };
    }
    let q: Own = { ...p, events: fixed };
    for (const { id, patch } of plan.patches) {
      if (patch.x !== undefined && patch.y !== undefined) q = endAt(q, id, [patch.x, patch.y], newId);
      else q = { ...q, events: q.events.map((e) => (e.id === id ? { ...e, ...patch } : e)) };
    }
    if (p.id === live && plan.end.phase === 2) q.beats = [q.beats[0], q.beats[1], 1];
    return fromTalk(q, plan.events, p.id === live, p.id === live ? t : undefined);
  });
  return parts.reduce((g, { pid, plan }) => {
    const i = g.points.findIndex((p) => p.id === pid);
    return plan.winner && g.points[i]?.done ? setResult(g, i, { winner: plan.winner, cause: undefined }) : g;
  }, { ...m, points });
}

/** calls: in the order said. start: the moment the talk was made (live), or the point's start (a retelling). */
export function planCalls(point: Point, calls: Call[], start: { phase: Phase; beat: number }, opts: PlanOpts): Plan {
  const id = opts.newId ?? newId;
  const events: TrackEvent[] = [];
  const beats = [...point.beats] as Point['beats'];
  let phase = start.phase;
  let beat = Math.max(1, start.beat);
  let winner: TeamKey | 'none' | undefined;
  const removes: string[] = [];
  const patches: Plan['patches'] = [];
  const rows: PlanRow[] = [];
  let lastOut: { row: number; e: TrackEvent } | undefined;
  const saved = (kind: TrackEvent['kind'], k: TeamKey, pid: string) => point.events.filter((e) => e.kind === kind && e.team === k && e.player === pid && !removes.includes(e.id));
  const when = (e: TrackEvent) => (point.steps ? (e.beat === 1 ? 'breakout' : `their step ${e.beat}`) : `${PH_SHORT[e.phase]} ${e.beat}`);
  const now = () => stateAt({ ...point, events: [...point.events, ...events] }, phase, beat);
  const rowOf = new Map<TrackEvent, number>();
  /** Taken back later in the same talk ("Holland out. ... Holland was not out"): that row comes up off, and what's after it doesn't count it. */
  const takeBack = (kind: TrackEvent['kind'], who: { team: TeamKey; player: string }, all = true) => {
    if (opts.ticked) return;
    for (const e of events.filter((q) => rowOf.has(q) && q.kind === kind && q.team === who.team && q.player === who.player).slice(all ? 0 : -1)) {
      events.splice(events.indexOf(e), 1);
      rows[rowOf.get(e)!].maybe = 'changed later in what you said';
      if (lastOut?.e === e) lastOut = undefined;
    }
  };
  const PH = ['Breakout', 'Mid game', 'Close-out'];

  for (const c of calls) {
    if (c.why || !c.cmds.length) {
      const why = c.why ?? 'Didn’t catch a call';
      // In general notes, words that aren't a call are simply the note.
      // (Talk that names no player, like "their snake player was slow", is just the note.)
      if (opts.general && (!c.named || c.talk || why === 'Didn’t catch a call')) rows.push({ status: 'note', label: 'Note' });
      else rows.push({ status: 'skip', label: c.said, why });
      continue;
    }
    const parts: string[] = [];
    const undoTo = { events: [...events], beats: [...beats] as Point['beats'], phase, beat, r: removes.length, p: patches.length, w: winner };
    let status: PlanRow['status'] = 'add';
    let why: string | undefined;
    let needs: number | undefined;
    for (const cmd of c.cmds) {
      if (cmd.kind === 'phase') {
        phase = cmd.phase;
        beat = Math.max(1, beats[phase]);
        if (!beats[phase]) beats[phase] = 1;
        parts.push(PH[phase]);
      } else if (cmd.kind === 'nextBeat') {
        beat += 1;
        beats[phase] = Math.max(beats[phase], beat);
        parts.push('Next moment');
      } else if (cmd.kind === 'undo') {
        status = 'skip';
        why = 'Use the Undo button';
      } else if (cmd.kind === 'won') {
        const name = cmd.team === 'none' ? 'No point' : `Point to ${opts.teamName(cmd.team)}`;
        parts.push(name);
        if (point.winner && point.winner !== cmd.team) {
          status = 'fix';
          winner = cmd.team;
          parts.push(`was ${point.winner === 'none' ? 'no point' : opts.teamName(point.winner)}`);
        } else if (point.winner === cmd.team) status = 'already';
        else winner = cmd.team;
      } else if (cmd.kind === 'shotBy') {
        // Only the out said right before it: when that call wasn't understood, an earlier out isn't the one.
        const last = lastOut?.row === rows.length - 1 && !lastOut.e.by ? lastOut.e : undefined;
        if (!last) {
          status = 'skip';
          why = `Who was shot by ${opts.pname(cmd.by.team, cmd.by.player)}?`;
        } else {
          last.by = { team: cmd.by.team, player: cmd.by.player };
          last.cause = 'Shot';
          needs = rows.length - 1;
          parts.push(`Shot by ${opts.pname(cmd.by.team, cmd.by.player)}`);
        }
      } else {
        const st = now().get(pkey(cmd.who.team, cmd.who.player));
        const who = opts.pname(cmd.who.team, cmd.who.player);
        if (!st) {
          status = 'skip';
          why = `${who} isn’t on the field this point`;
        } else if (cmd.kind === 'notOut') {
          const outs = saved('out', st.team, st.player);
          takeBack('out', st);
          if (!outs.length) {
            if (status === 'add' && !parts.length) status = 'already';
            parts.push(`${who} not out`);
          } else {
            status = 'fix';
            removes.push(...outs.map((e) => e.id));
            parts.push(`${who} back in (takes back the out at ${when(outs[0])})`);
          }
        } else if (cmd.kind === 'noPenalty') {
          const pens = saved('penalty', st.team, st.player);
          takeBack('penalty', st);
          if (!pens.length) {
            if (status === 'add') status = 'already';
            parts.push(`No penalty on ${who}`);
          } else if (pens.length > 1) {
            status = 'skip';
            why = `${who} has ${pens.length} penalties: fix it on the field`;
          } else {
            status = 'fix';
            removes.push(pens[0].id);
            parts.push(`Take back the penalty on ${who} (${when(pens[0])})`);
          }
        } else if (cmd.kind === 'out') {
          const out = saved('out', st.team, st.player)[0];
          const byKey = (b?: { team: TeamKey; player: string }) => (b ? b.team + b.player : '');
          if (out && cmd.by && byKey(out.by) !== byKey(cmd.by)) {
            // Said who shot them, and it's not who's saved: a fix to confirm.
            status = 'fix';
            patches.push({ id: out.id, patch: { by: { team: cmd.by.team, player: cmd.by.player }, cause: 'Shot' } });
            parts.push(`Shot by ${opts.pname(cmd.by.team, cmd.by.player)}, not ${out.by ? opts.pname(out.by.team, out.by.player) : 'no one'} (${who})`);
          } else if (out || !st.alive) {
            if (status === 'add') status = 'already';
            parts.push(`${who} out`);
          } else {
            lastOut = { row: rows.length, e: { id: id(), phase, beat, kind: 'out', team: st.team, player: st.player, x: st.x, y: st.y, by: cmd.by ? { team: cmd.by.team, player: cmd.by.player } : undefined, cause: cmd.by ? 'Shot' : undefined, staff: opts.staff } };
            events.push(lastOut.e);
            parts.push(`${who} out${cmd.by ? ', shot by ' + opts.pname(cmd.by.team, cmd.by.player) : ''}`);
          }
        } else if (cmd.kind === 'fact') {
          // Where: the bunker said in the same call, else where they were last logged. Never the start box: that's only where they began.
          const to = c.cmds.find((x) => x.kind === 'move');
          const seen = [...point.events, ...events].some((e) => e.kind === 'move' && e.team === st.team && e.player === st.player);
          const [x, y] = to ? clamp(to.to.x + (teamSide(point, st.team) === 'left' ? -3 : 3), to.to.y) : [st.x, st.y];
          events.push({ id: id(), phase, beat, kind: 'note', fact: cmd.fact, team: st.team, player: st.player, x, y, spotUnknown: to || seen ? undefined : true, text: FACT_INFO[cmd.fact].log, staff: opts.staff });
          const where = !to && seen ? opts.placeName?.(x, y) : undefined;
          parts.push(`${parts.some((q) => q.startsWith(who)) ? '' : who + ': '}${FACT_INFO[cmd.fact].log[0].toLowerCase()}${FACT_INFO[cmd.fact].log.slice(1)}${where ? `, at ${where}` : ''}`);
        } else if (cmd.kind === 'penalty') {
          events.push({ id: id(), phase, beat, kind: 'penalty', team: st.team, player: st.player, x: st.x, y: st.y, level: cmd.level ?? 'minor', pulled: [], staff: opts.staff });
          parts.push(cmd.level ? `${PENALTY_LABEL[cmd.level]} penalty on ${who}` : `Penalty on ${who}`);
        } else if (cmd.kind === 'move' && cmd.fix && saved('move', st.team, st.player).length) {
          // "Holland went to snake 2, not snake 1": change the saved move, if there's just one to change.
          const moves = saved('move', st.team, st.player);
          if (moves.length > 1) {
            status = 'skip';
            why = `${who} moved ${moves.length} times this point: fix it on the field`;
          } else {
            const m = moves[0];
            const [x, y] = clamp(cmd.to.x + (teamSide(point, st.team) === 'left' ? -3 : 3), cmd.to.y);
            status = 'fix';
            // A move with no route (a breakout) stays without one, rather than drawing a made-up start.
            patches.push({ id: m.id, patch: { x, y, ...(m.path ? { path: [...m.path.slice(0, 2), x, y] } : {}) } });
            const was = opts.placeName?.(m.x, m.y);
            parts.push(`${who} to ${cmd.half ? `${opts.teamName(cmd.half)}’s ` : ''}${cmd.to.as ?? cmd.to.name}${was ? `, not ${was}` : ''} (${when(m)})`);
          }
        } else if (cmd.kind === 'move') {
          if (!st.alive) {
            status = 'skip';
            why = `${who} is already out by then`;
          } else {
            // "Actually, Holland went to snake 2, not snake 1", right after saying snake 1.
            if (cmd.fix) takeBack('move', st, false);
            // Stand just on the near side of the bunker, toward their own end.
            const [x, y] = clamp(cmd.to.x + (teamSide(point, st.team) === 'left' ? -3 : 3), cmd.to.y);
            const bunker = `${cmd.half ? `${opts.teamName(cmd.half)}’s ` : ''}${cmd.to.as ?? cmd.to.name}`;
            // "Moran is still in snake 1", and he's logged there already: not a second move.
            if (Math.hypot(st.x - x, st.y - y) < 4) {
              if (c.cmds.some((q) => q.kind === 'fact')) continue;
              if (!parts.length) status = 'already';
              parts.push(`${who} in ${bunker}`);
              continue;
            }
            events.push({ id: id(), phase, beat, kind: 'move', team: st.team, player: st.player, x, y, path: [st.x, st.y, x, y], shooting: cmd.shooting || undefined, staff: opts.staff });
            parts.push(`${who} to ${bunker}${cmd.shooting ? ', shooting' : ''}`);
          }
        }
      }
    }
    // "Moran trades with Holland" when Moran's out is in already: Holland's is still new.
    if (status === 'already' && events.some((e) => !undoTo.events.includes(e))) status = 'add';
    // After a trade, or a call that's left out, "shot by" could be about anyone.
    if (lastOut?.row === rows.length && (status !== 'add' || c.cmds.filter((q) => q.kind === 'out').length > 1)) lastOut = undefined;
    // A skipped call adds nothing: take back what its other parts added.
    if (status === 'skip') {
      removes.length = undoTo.r;
      patches.length = undoTo.p;
      winner = undoTo.w;
      events.splice(0, events.length, ...undoTo.events);
      beats.splice(0, 3, ...undoTo.beats);
      phase = undoTo.phase;
      beat = undoTo.beat;
      rows.push({ status, label: c.said, why });
    }
    else {
      for (const e of events) if (!rowOf.has(e)) rowOf.set(e, rows.length);
      rows.push({ status, label: (status === 'fix' ? 'Change: ' : '') + parts.join(' · '), near: c.near, maybe: c.maybe, needs });
    }
  }
  return { rows, events, beats, end: { phase, beat }, winner, removes, patches };
}
