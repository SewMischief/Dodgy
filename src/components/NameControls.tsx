import { nudge, sideLabel, type NameAt, type NameSide, type Named } from '../lib/nameLabels';
import { Ic } from '../lib/lineIcons';

/** Side 1, Side 2, or All: which end's names show (Goldy's pick Name-B2). */
export function NameSideChips({ side, onSide, flip, onFlip }: { side: NameSide | undefined; onSide: (s: NameSide) => void; flip?: boolean; onFlip: (on: boolean) => void }) {
  return (
    <div className="seg-row name-sides" role="tablist" aria-label="Which names show">
      {([1, 2, 'all'] as const).map((s) => (
        <button key={s} role="tab" aria-selected={(side ?? 'all') === s} className={'btn seg' + ((side ?? 'all') === s ? ' on' : '')} onClick={() => onSide(s)}>
          {sideLabel(s)}
        </button>
      ))}
      <button className={'btn seg' + (flip ? ' on' : '')} aria-pressed={!!flip} title="Each end's name reads upright from that end" onClick={() => onFlip(!flip)}>
        <Ic n="flip" /> Flip
      </button>
    </div>
  );
}

/**
 * A bunker's or zone's two names (one per team's end) and its label's nudge and 15° turn (Goldy, Dec 18).
 * `place` = false hides the nudge and turn row (the 3D walk paints names on the bunker's faces).
 */
export default function NameControls({
  item,
  onChange,
  hint,
  place = true,
  autoFocus,
}: {
  item: Named;
  onChange: (patch: { name?: string; name2?: string; nameAt?: NameAt }) => void;
  hint?: string;
  place?: boolean;
  autoFocus?: boolean;
}) {
  const move = (dx: number, dy: number, turn: number) => onChange({ nameAt: nudge(item.nameAt, dx, dy, turn) });
  return (
    <div className="name-ctl">
      <div className="name-ins">
        <label>
          <span className="muted small">Side 1</span>
          <input className="text-input slim" placeholder={hint ?? 'Name it (e.g. Viper)'} value={item.name ?? ''} autoFocus={autoFocus} onChange={(e) => onChange({ name: e.target.value })} />
        </label>
        <label>
          <span className="muted small">Side 2</span>
          <input className="text-input slim" placeholder={item.name?.trim() || 'Same as side 1'} value={item.name2 ?? ''} onChange={(e) => onChange({ name2: e.target.value || undefined })} />
        </label>
      </div>
      {place && (
        <div className="name-move" aria-label="Move the name">
          <button className="btn icon" aria-label="Turn left 15°" onClick={() => move(0, 0, -1)}>⟲</button>
          <button className="btn icon" aria-label="Turn right 15°" onClick={() => move(0, 0, 1)}>⟳</button>
          <button className="btn icon" aria-label="Move left" onClick={() => move(-1, 0, 0)}><Ic n="goLeft" /></button>
          <button className="btn icon" aria-label="Move up" onClick={() => move(0, -1, 0)}><Ic n="goUp" /></button>
          <button className="btn icon" aria-label="Move down" onClick={() => move(0, 1, 0)}><Ic n="goDown" /></button>
          <button className="btn icon" aria-label="Move right" onClick={() => move(1, 0, 0)}><Ic n="goRight" /></button>
          <span className="muted small name-at">{item.nameAt ? `${item.nameAt.rot}°` : ''}</span>
          {item.nameAt && <button className="btn" onClick={() => onChange({ nameAt: undefined })}>Reset</button>}
        </div>
      )}
    </div>
  );
}
