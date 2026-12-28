import { pct } from './stats';
import { enough, notEnough } from './watch';

/** Counts first (E3, Goldy Dec 15): "1 of 1", and a percent only after 5 sightings from 2 games. */
export default function PctTile({ n, of, games, label }: { n: number; of: number; games: number; label: string }) {
  const ok = enough(of, games);
  if (!of) return <div className="tile"><span className="tile-num">–</span><span className="muted small">{label} · nothing to count yet</span></div>;
  return (
    <div className="tile">
      <span className="tile-num">{ok ? `${pct(n, of)}%` : `${n} of ${of}`}</span>
      <span className="muted small">
        {label}
        {ok ? ` (${n} of ${of})` : ` · ${notEnough(of, games)}`}
      </span>
    </div>
  );
}
