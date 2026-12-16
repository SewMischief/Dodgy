// Pick who is on the field from the team name (Goldy, Dec 16, Pick-B): tap the name over a roster, pick up to 5,
// count the ones you don't know, then Done folds it back into the name. Replaces the full page before each point.
import type { Breakout, Team, TeamKey } from './types';
import { isUnknown, namedIn, togglePlayer, unknownCount, withUnknowns } from './unknown';

const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => w[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase();

export default function PickPanel({
  k,
  team,
  ids,
  short,
  color,
  side,
  started,
  breakouts,
  bo,
  onIds,
  onShort,
  onBo,
  onName,
  onClose,
}: {
  k: TeamKey;
  team?: Team;
  ids: string[];
  short: number;
  color: string;
  side: 'left' | 'right';
  started: boolean;
  breakouts: Breakout[];
  bo: string;
  onIds: (ids: string[]) => void;
  onShort: (n: number) => void;
  onBo: (id: string) => void;
  onName: (blank: string, pid: string) => void;
  onClose: () => void;
}) {
  const max = 5 - short;
  const named = namedIn(ids);
  const unk = unknownCount(ids);
  const players = team?.players ?? [];
  const blanks = ids.filter(isUnknown);
  const free = players.filter((p) => !ids.includes(p.id));
  const b = breakouts.find((x) => x.id === bo);
  const numOf = (pid: string) => {
    const p = players.find((x) => x.id === pid);
    return p ? p.number || initials(p.name) : '?';
  };
  // Goldy (Dec 16): save taps. The 5th pick (a ? counts) closes the list by itself.
  const pick = (next: string[]) => {
    onIds(next);
    if (next.length >= max && next.length > ids.length) onClose();
  };
  const label = (pid: string) => {
    const p = players.find((x) => x.id === pid);
    return p ? `${p.number ? '#' + p.number + ' ' : ''}${p.name}` : '?';
  };
  return (
    <div className={'pick-panel ' + side} role="dialog" aria-label={`${team?.name ?? 'Team ' + k}: who is on`}>
      <div className="pk-head">
        <b>{started ? 'Who was the ?' : 'Who is on?'}</b>
        <span className="pk-count">
          {named.length} named{unk ? ` + ${unk} ?` : ''} = {ids.length} of {max}
        </span>
      </div>
      {!started && (
        <>
          <div className="pk-unk">
            <span>? I don't know</span>
            <span className="pk-step">
              <button className="btn" aria-label="One fewer I don't know" disabled={!unk} onClick={() => onIds(withUnknowns(ids, unk - 1, max))}>
                −
              </button>
              <b>{unk}</b>
              <button className="btn" aria-label="One more I don't know" disabled={ids.length >= max} onClick={() => pick(withUnknowns(ids, unk + 1, max))}>
                +
              </button>
            </span>
          </div>
          {/* Picked players leave the list (their icons go on the start box); tap one here to take it back. */}
          {ids.length > 0 && (
            <div className="pk-picked" aria-label="Picked">
              {ids.map((pid, i) => (
                <button key={pid} className={'pk-num' + (isUnknown(pid) ? ' unk' : '')} style={isUnknown(pid) ? undefined : { borderColor: color }} onClick={() => onIds(ids.filter((x) => x !== pid))} aria-label={`Take back ${isUnknown(pid) ? 'a ?' : label(pid)}`}>
                  {isUnknown(pid) ? '?' : numOf(pid)}
                  {b?.slots[i] && <small>{i + 1}</small>}
                </button>
              ))}
              <span className="muted small">tap to take back</span>
            </div>
          )}
          <div className="pk-list">
            {players
              .filter((p) => !ids.includes(p.id))
              .map((p) => (
                <button key={p.id} className="pk-row" disabled={ids.length >= max && !unk} onClick={() => pick(togglePlayer(ids, p.id, max))}>
                  <span className="pk-num" style={{ borderColor: color }}>{p.number || initials(p.name)}</span>
                  <span className="pk-name">{p.name}</span>
                </button>
              ))}
            {players.length === 0 && <p className="muted small">No roster for this team yet. Add players in the tournament's Teams tab, or use I don't know.</p>}
          </div>
          <div className="pk-opts">
            <span className="muted small">Starting short</span>
            {[0, 1, 2, 3].map((n) => (
              <button
                key={n}
                className={'btn seg small-btn' + (short === n ? ' on' : '')}
                onClick={() => {
                  onShort(n);
                  if (ids.length > 5 - n) onIds([...named, ...ids.filter(isUnknown)].slice(0, 5 - n));
                }}
              >
                {n}
              </button>
            ))}
          </div>
          {breakouts.length > 0 && (
            <div className="pk-opts">
              <span className="muted small">Breakout</span>
              <button className={'btn seg small-btn' + (bo === '' ? ' on' : '')} onClick={() => onBo('')}>
                Track live
              </button>
              {breakouts.map((x) => (
                <button key={x.id} className={'btn seg small-btn' + (bo === x.id ? ' on' : '')} onClick={() => onBo(x.id)}>
                  {x.name}
                </button>
              ))}
            </div>
          )}
          {b && <p className="small pk-hint">Tap players in breakout order: {b.slots.map((sl, i) => `${i + 1}. ${sl.label}`).join(' · ')}</p>}
        </>
      )}
      {started && (
        <div className="pk-list one">
          {blanks.length === 0 && <p className="muted small">Everyone on the field is named. Players are set once the point starts.</p>}
          {blanks.map((x) => (
            <label key={x} className="pk-name-row">
              <span className="pk-num unk">?</span>
              <select value="" onChange={(e) => e.target.value && onName(x, e.target.value)} aria-label={`Who was ${x}`}>
                <option value="">Who was it?</option>
                {free.map((p) => (
                  <option key={p.id} value={p.id}>
                    {label(p.id)}
                  </option>
                ))}
              </select>
            </label>
          ))}
          {blanks.length > 0 && <p className="muted small">Naming a ? moves everything it did this point to that player. Undo takes it back.</p>}
        </div>
      )}
      <button className="btn primary pk-done" onClick={onClose}>
        Done
      </button>
    </div>
  );
}
