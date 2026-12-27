// Review › Games › From watchers (Plan B step 8): one game as the watchers saw it. The most-agreed answer wins;
// only even splits are marked for you to check. A watcher whose copy is clearly wrong can be left out with one
// tap, and added back.
import { Sheet } from '../components/Sheet';
import type { CombinedWatch } from '../watch/combine';
import { Ic } from '../lib/lineIcons';

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

export default function WatchGame({ w, onDrop, onClose }: { w: CombinedWatch; onDrop: (dev: string, drop: boolean) => void; onClose: () => void }) {
  const [a, b] = w.teams;
  return (
    <Sheet title={`${a} vs ${b}: from watchers`} onClose={onClose}>
      <div className="ev-kicker">Watchers</div>
      <ul className="wg-watchers">
        {w.watchers.map((x) => (
          <li key={x.dev} className={x.dropped ? 'dropped' : ''}>
            <span>{x.by}</span>
            <button className="btn" onClick={() => onDrop(x.dev, !x.dropped)}>{x.dropped ? 'Add back' : 'Leave out'}</button>
          </li>
        ))}
      </ul>
      {w.splits > 0 && <p className="small"><b><Ic n="scale" /> {w.splits} even {w.splits === 1 ? 'split' : 'splits'}</b> <span className="muted">marked below for you to check.</span></p>}
      <ol className="wg-points">
        {w.points.map((p, i) => (
          <li key={i}>
            <div className="row gap wrap">
              <b>Point {i + 1}</b>
              <span className="muted small">started {p.start[0]}–{p.start[1]} · seen by {p.seenBy}</span>
              <span className={p.winSplit ? 'wg-split' : ''}>{p.winSplit ? <><Ic n="scale" /> winner split</> : p.win === undefined ? 'not finished' : p.win === -1 ? 'no score' : `${p.win === 0 ? a : b} won`}</span>
            </div>
            {p.outs.length > 0 && (
              <ul className="wg-outs">
                {p.outs.map((o) => (
                  <li key={o.side + o.num} className={o.split ? 'wg-split' : o.out ? '' : 'muted'}>
                    {o.split ? <><Ic n="scale" /> </> : o.out ? <><Ic n="cross" /> </> : '? '}#{o.num} {o.side === 0 ? a : b} at {fmt(o.s)} <span className="muted small">({o.votes} of {o.of})</span>
                  </li>
                ))}
              </ul>
            )}
            {p.notes.map((n, k) => <p key={k} className="small"><Ic n="note" /> {n.text} <span className="muted">· {n.by}</span></p>)}
          </li>
        ))}
      </ol>
      {w.jumps.length > 0 && (
        <>
          <div className="ev-kicker">Jump-in notes</div>
          {w.jumps.map((j) => <p key={j.by + j.at} className="small"><Ic n="note" /> {j.score ? `(${j.score[0]}–${j.score[1]}) ` : ''}{j.text} <span className="muted">· {j.by}, {new Date(j.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span></p>)}
        </>
      )}
    </Sheet>
  );
}
