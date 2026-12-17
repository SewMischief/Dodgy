// What voice calls would add to a point, worked out before anything is saved, so the person sees it first
// (Goldy: never guess; anything not understood stays plain text to fix). Nothing here removes or changes what's
// already logged: a call about something already recorded is shown as "already in", and a call that clashes with
// it stays plain text with the reason.

import { FIELD_LENGTH, FIELD_WIDTH } from '../lib/types';
import { newId } from '../lib/store';
import { pkey, stateAt, teamSide } from './logic';
import type { Phase, Point, TeamKey, TrackEvent } from './types';
import type { Call } from './voice';

export interface PlanRow {
  /** add = will be added; already = it's in already; skip = stays plain text (why says why). */
  status: 'add' | 'already' | 'skip';
  label: string;
  why?: string;
}

export interface Plan {
  rows: PlanRow[];
  events: TrackEvent[];
  beats: Point['beats'];
  /** Where the screen should be after (the last moment a call landed on). */
  end: { phase: Phase; beat: number };
  winner?: TeamKey | 'none';
}

const clamp = (x: number, y: number): [number, number] => [Math.max(0, Math.min(FIELD_LENGTH, x)), Math.max(0, Math.min(FIELD_WIDTH, y))];

/**
 * calls: in the order said. start: the moment the talk was made (live), or the point's start (a retelling).
 * pname names a player for labels.
 */
export function planCalls(
  point: Point,
  calls: Call[],
  start: { phase: Phase; beat: number },
  opts: { staff?: string; pname: (k: TeamKey, id: string) => string; teamName: (k: TeamKey) => string; newId?: () => string },
): Plan {
  const id = opts.newId ?? newId;
  const events: TrackEvent[] = [];
  const beats = [...point.beats] as Point['beats'];
  let phase = start.phase;
  let beat = Math.max(1, start.beat);
  let winner: TeamKey | 'none' | undefined;
  const rows: PlanRow[] = [];
  const now = () => stateAt({ ...point, events: [...point.events, ...events] }, phase, beat);
  const PH = ['Breakout', 'Mid game', 'Close-out'];

  for (const c of calls) {
    if (c.why || !c.cmds.length) {
      rows.push({ status: 'skip', label: c.said, why: c.why ?? 'Didn’t catch a call' });
      continue;
    }
    const parts: string[] = [];
    const undoTo = { n: events.length, beats: [...beats] as Point['beats'], phase, beat };
    let status: PlanRow['status'] = 'add';
    let why: string | undefined;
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
        if (point.winner && point.winner !== cmd.team) {
          status = 'skip';
          why = `Already saved as ${point.winner === 'none' ? 'no point' : opts.teamName(point.winner)}. Change it in the point menu.`;
        } else if (point.winner === cmd.team) status = 'already';
        else winner = cmd.team;
        parts.push(name);
      } else if (cmd.kind === 'shotBy') {
        const last = [...events].reverse().find((e) => e.kind === 'out' && !e.by);
        if (!last) {
          status = 'skip';
          why = 'No out in this talk to credit';
        } else {
          last.by = { team: cmd.by.team, player: cmd.by.player };
          last.cause = 'Shot';
          parts.push(`Shot by ${opts.pname(cmd.by.team, cmd.by.player)}`);
        }
      } else {
        const st = now().get(pkey(cmd.who.team, cmd.who.player));
        const who = opts.pname(cmd.who.team, cmd.who.player);
        if (!st) {
          status = 'skip';
          why = `${who} isn’t on the field this point`;
        } else if (cmd.kind === 'out') {
          if (!st.alive) {
            if (status === 'add') status = 'already';
            parts.push(`${who} out`);
          } else {
            events.push({ id: id(), phase, beat, kind: 'out', team: st.team, player: st.player, x: st.x, y: st.y, by: cmd.by ? { team: cmd.by.team, player: cmd.by.player } : undefined, cause: cmd.by ? 'Shot' : undefined, staff: opts.staff });
            parts.push(`${who} out${cmd.by ? ', shot by ' + opts.pname(cmd.by.team, cmd.by.player) : ''}`);
          }
        } else if (cmd.kind === 'penalty') {
          events.push({ id: id(), phase, beat, kind: 'penalty', team: st.team, player: st.player, x: st.x, y: st.y, level: 'minor', pulled: [], staff: opts.staff });
          parts.push(`Penalty on ${who}`);
        } else if (cmd.kind === 'move') {
          if (!st.alive) {
            status = 'skip';
            why = `${who} is already out by then`;
          } else {
            // Stand just on the near side of the bunker, toward their own end.
            const [x, y] = clamp(cmd.to.x + (teamSide(point, st.team) === 'left' ? -3 : 3), cmd.to.y);
            events.push({ id: id(), phase, beat, kind: 'move', team: st.team, player: st.player, x, y, path: [st.x, st.y, x, y], shooting: cmd.shooting || undefined, staff: opts.staff });
            parts.push(`${who} to ${cmd.to.name}${cmd.shooting ? ', shooting' : ''}`);
          }
        }
      }
    }
    // A skipped call adds nothing: take back what its other parts added.
    if (status === 'skip') {
      events.length = undoTo.n;
      beats.splice(0, 3, ...undoTo.beats);
      phase = undoTo.phase;
      beat = undoTo.beat;
      rows.push({ status, label: c.said, why });
    }
    else rows.push({ status, label: parts.join(' · ') });
  }
  return { rows, events, beats, end: { phase, beat }, winner };
}
