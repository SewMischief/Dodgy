// What voice calls would add to a point, worked out before anything is saved, so the person sees it first
// (Goldy: never guess; anything not understood stays plain text to fix). Nothing here removes or changes what's
// already logged: a call about something already recorded is shown as "already in", and a call that clashes with
// it stays plain text with the reason.

import { FIELD_LENGTH, FIELD_WIDTH } from '../lib/types';
import { newId } from '../lib/store';
import { pkey, stateAt, teamSide } from './logic';
import type { Phase, Point, TeamKey, TrackEvent } from './types';
import type { Call } from './voice';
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

/**
 * calls: in the order said. start: the moment the talk was made (live), or the point's start (a retelling).
 * pname names a player for labels.
 */
export function planCalls(
  point: Point,
  calls: Call[],
  start: { phase: Phase; beat: number },
  opts: { staff?: string; pname: (k: TeamKey, id: string) => string; teamName: (k: TeamKey) => string; newId?: () => string; general?: boolean; placeName?: (x: number, y: number) => string | undefined },
): Plan {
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
  const PH = ['Breakout', 'Mid game', 'Close-out'];

  for (const c of calls) {
    if (c.why || !c.cmds.length) {
      const why = c.why ?? 'Didn’t catch a call';
      // In general notes, words that aren't a call are simply the note.
      // (Talk that names no player, like "their snake player was slow", is just the note.)
      if (opts.general && (!c.named || why === 'Didn’t catch a call')) rows.push({ status: 'note', label: 'Note' });
      else rows.push({ status: 'skip', label: c.said, why });
      continue;
    }
    const parts: string[] = [];
    const undoTo = { n: events.length, beats: [...beats] as Point['beats'], phase, beat, r: removes.length, p: patches.length, w: winner };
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
          events.push({ id: id(), phase, beat, kind: 'penalty', team: st.team, player: st.player, x: st.x, y: st.y, level: 'minor', pulled: [], staff: opts.staff });
          parts.push(`Penalty on ${who}`);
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
            // Stand just on the near side of the bunker, toward their own end.
            const [x, y] = clamp(cmd.to.x + (teamSide(point, st.team) === 'left' ? -3 : 3), cmd.to.y);
            // "Moran in snake 1, shooting over the top", and he's logged there already: not a second move.
            if (c.cmds.some((q) => q.kind === 'fact') && Math.hypot(st.x - x, st.y - y) < 4) continue;
            events.push({ id: id(), phase, beat, kind: 'move', team: st.team, player: st.player, x, y, path: [st.x, st.y, x, y], shooting: cmd.shooting || undefined, staff: opts.staff });
            parts.push(`${who} to ${cmd.half ? `${opts.teamName(cmd.half)}’s ` : ''}${cmd.to.as ?? cmd.to.name}${cmd.shooting ? ', shooting' : ''}`);
          }
        }
      }
    }
    // "Moran trades with Holland" when Moran's out is in already: Holland's is still new.
    if (status === 'already' && events.length > undoTo.n) status = 'add';
    // After a trade, or a call that's left out, "shot by" could be about anyone.
    if (lastOut?.row === rows.length && (status !== 'add' || c.cmds.filter((q) => q.kind === 'out').length > 1)) lastOut = undefined;
    // A skipped call adds nothing: take back what its other parts added.
    if (status === 'skip') {
      removes.length = undoTo.r;
      patches.length = undoTo.p;
      winner = undoTo.w;
      events.length = undoTo.n;
      beats.splice(0, 3, ...undoTo.beats);
      phase = undoTo.phase;
      beat = undoTo.beat;
      rows.push({ status, label: c.said, why });
    }
    else rows.push({ status, label: (status === 'fix' ? 'Change: ' : '') + parts.join(' · '), near: c.near, maybe: c.maybe, needs });
  }
  return { rows, events, beats, end: { phase, beat }, winner, removes, patches };
}
