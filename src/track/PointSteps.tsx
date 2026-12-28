import { type Own, onField } from './ownSteps';
import type { TeamKey, TrackEvent } from './types';
import { fmtSecs } from './watch';

/** Which of their steps something was in, and when it was tapped, if that's known. */
export function whenOf(p: Own, e: TrackEvent): string {
  const t = e.kind === 'move' || e.kind === 'aim' ? p.steps[`${e.team}:${e.player}`]?.[e.beat - 1] : e.t;
  const part = e.kind === 'out' || e.kind === 'penalty' || e.kind === 'note' ? (e.phase === 0 ? 'On the break' : e.phase === 2 ? 'Close-out' : 'After the break') : e.beat === 1 ? 'Breakout' : `Step ${e.beat}`;
  return part + (typeof t === 'number' ? `, tapped at ${fmtSecs(t / 1000)}` : '');
}

/** Everything logged in a point where players have steps of their own: by player, because only their own order is known. */
export default function PointSteps({ p, colors, pname, text, onEvent }: { p: Own; colors: Record<TeamKey, string>; pname: (k: TeamKey, id: string) => string; text: (e: TrackEvent) => string; onEvent: (e: TrackEvent) => void }) {
  const men = onField(p).map((w) => ({ w, evs: p.events.filter((e) => e.team === w.team && e.player === w.player).sort((a, b) => a.beat - b.beat) })).filter((m) => m.evs.length);
  return (
    <details className="timeline" open>
      <summary>Each player ({p.events.length} actions)</summary>
      {!men.length && <p className="muted small">Nothing logged in this point yet.</p>}
      {men.map(({ w, evs }) => (
        <section key={w.team + w.player}>
          <h4 className="ps-h"><span className="team-dot" style={{ background: colors[w.team] }} /> {pname(w.team, w.player)}</h4>
          <ul className="ev-list">
            {evs.map((e) => (
              <li key={e.id}>
                <button className="ev-row" onClick={() => onEvent(e)}>
                  <span>{text(e).replace(pname(w.team, w.player), '').replace(/^[:\s]+/, '').replace(/^./, (c) => c.toUpperCase())} <span className="muted">· {whenOf(p, e)}</span></span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </details>
  );
}
