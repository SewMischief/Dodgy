// Review: are these two logs one game? Joining changes neither log, and Scouts in the combined game takes it back.
import { useState } from 'react';
import { Sheet } from '../components/Sheet';
import { score } from '../track/logic';
import type { Combined } from '../track/merge';
import { say } from '../track/sameGame';
import { saveMatch } from '../track/store';
import type { Pair } from './pairs';

const scouts = (c: Combined) => c.copies.map((m) => m.staffName || 'Someone').join(', ');
const when = (c: Combined) => new Date(c.match.points[0]?.began ?? c.match.createdAt).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', ...(!c.match.dayOnly && { hour: 'numeric', minute: '2-digit' }) });

export default function JoinGames({ pairs, name, onDone, onClose }: { pairs: Pair[]; name: (teamId: string) => string; onDone: () => void; onClose: () => void }) {
  const [pair, setPair] = useState(pairs.length === 1 ? pairs[0] : null);
  if (!pair)
    return (
      <Sheet title="Join two games" onClose={onClose}>
        {pairs.map((p) => (
          <button key={p.games.map((c) => c.key).join()} className="rv-line" onClick={() => setPair(p)}>
            <span className="rv-names">
              {name(p.games[0].match.teamA)} v {name(p.games[0].match.teamB)}
              <small>{p.games.map((c) => c.match.label || 'No name').join(' and ')}</small>
            </span>
            <span aria-hidden>›</span>
          </button>
        ))}
      </Sheet>
    );
  const answer = async (yes: boolean) => {
    await saveMatch(say(pair.games[0].copies, pair.games[1].copies, yes, Date.now()));
    onDone();
  };
  return (
    <Sheet title="One game or two?" onClose={onClose}>
      {pair.games.map((c) => {
        const s = score(c.match);
        return (
          <div key={c.key} className="rv-same">
            <b>{c.match.label || 'No name'}</b>
            <span>{name(c.match.teamA)} {s.A}–{s.B} {name(c.match.teamB)}</span>
            <span className="muted small">{scouts(c)} · {when(c)}</span>
          </div>
        );
      })}
      <div className="sheet-actions">
        <button className="btn" onClick={() => void answer(false)}>Two games</button>
        <button className="btn primary" onClick={() => void answer(true)}>One game, join them</button>
      </div>
    </Sheet>
  );
}
